//! Reads the names that are written on the picture of a map, on this computer and
//! without the internet. One model finds where something is written, another reads it.
//! Where they come from is told in `names-on-maps/README.md`.

use image::{RgbImage, imageops};
use rten::Model;
use rten_tensor::{NdTensor, prelude::*};
use serde::Serialize;

static FIND: &[u8] = include_bytes!("../names-on-maps/find.onnx");
static READ: &[u8] = include_bytes!("../names-on-maps/read.onnx");
/// The letters that the second model tells apart, in its order.
const LETTERS: &str = include_str!("../names-on-maps/letters.txt");

/// The picture is read in tiles, since names are small on a large map. A name on the
/// edge of a tile is whole on the next one.
const TILE: u32 = 1600;
const STEP: u32 = 1200;
/// Small names are read better on an enlarged picture, a very large one needs no such
/// help and would take minutes.
const ENLARGED: f32 = 2.0;
const LONGEST: f32 = 5600.0;

/// Points along the longer side of the picture on which writing is only looked for.
const LOOKED_AT: f32 = 1600.0;

/// How sure the models have to be, measured on trial maps.
const INK: f32 = 0.3;
const IS_TEXT: f32 = 0.5;
const IS_READ: f32 = 0.6;

/// Something that is written on a map. Its middle and size are in millionths of the
/// width and height of the picture, like the place of a pin.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Written {
    pub text: String,
    /// From 0 to 1.
    pub sure: f32,
    pub x: u32,
    pub y: u32,
    /// Along the line and across it, both in millionths of the height.
    pub length: u32,
    pub height: u32,
}

/// Reads all names. `tell` gets how much is done, from 0 to 1, and answers whether to
/// go on.
pub fn read(image: &[u8], tell: impl Fn(f32) -> bool) -> Result<Vec<Written>, String> {
    let picture = image::load_from_memory(image)
        .map_err(|e| e.to_string())?
        .to_rgb8();
    let load = |model: &'static [u8]| Model::load_static_slice(model).map_err(|e| e.to_string());
    let (find, reader) = (load(FIND)?, load(READ)?);
    let letters: Vec<char> = LETTERS.chars().collect();
    let (width, height) = picture.dimensions();
    let scale = ENLARGED.min(LONGEST / width.max(height) as f32);
    let size = |length: u32| ((length as f32 * scale) as u32).max(1);
    let tiles: Vec<(u32, u32)> = starts(size(height))
        .flat_map(|y| starts(size(width)).map(move |x| (x, y)))
        .collect();
    let mut lines: Vec<(Line, String, f32)> = Vec::new();
    for (i, &(left, top)) in tiles.iter().enumerate() {
        if !tell(i as f32 / tiles.len() as f32) {
            return Ok(Vec::new());
        }
        let own = |at: u32| (at as f32 / scale) as u32;
        let (x, y) = (own(left), own(top));
        let wide = own(TILE).min(width - x).max(1);
        let high = own(TILE).min(height - y).max(1);
        let part = imageops::crop_imm(&picture, x, y, wide, high).to_image();
        let tile = imageops::resize(&part, size(wide), size(high), imageops::CatmullRom);
        for line in lines_on(&find, &tile)? {
            let Some((text, sure)) = read_line(&reader, &letters, &tile, &line)? else {
                continue;
            };
            let on_map = Line {
                middle: (line.middle.0 + left as f32, line.middle.1 + top as f32),
                ..line
            };
            lines.push((on_map, text, sure));
        }
    }
    // What two tiles saw is kept once, as the longer of the two.
    lines.sort_by(|a, b| b.0.length.total_cmp(&a.0.length));
    let mut kept: Vec<(Line, String, f32)> = Vec::new();
    for line in lines {
        if !kept.iter().any(|(k, ..)| k.holds(line.0.middle)) {
            kept.push(line);
        }
    }
    let millionths = |part: f32, of: u32| (part / (of as f32 * scale) * 1e6).clamp(0.0, 1e6) as u32;
    let written = kept.into_iter().map(|(line, text, sure)| Written {
        text,
        sure,
        x: millionths(line.middle.0, width),
        y: millionths(line.middle.1, height),
        length: millionths(line.length, height),
        height: millionths(line.height, height),
    });
    Ok(written.collect())
}

/// Where something is written on a map, whatever it says. Its middle is in parts of the
/// width and height of the picture, its size in parts of the height.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Writing {
    pub x: f32,
    pub y: f32,
    /// The direction of reading, of length 1.
    pub along: (f32, f32),
    pub length: f32,
    pub height: f32,
}

/// Finds everything that is written. Rivers, islands and ships can look like writing, so
/// it has to be readable, but not free of mistakes. That is much faster than `read`.
pub fn writing(image: &[u8]) -> Result<Vec<Writing>, String> {
    let picture = image::load_from_memory(image)
        .map_err(|e| e.to_string())?
        .to_rgb8();
    let load = |model: &'static [u8]| Model::load_static_slice(model).map_err(|e| e.to_string());
    let (find, reader) = (load(FIND)?, load(READ)?);
    let letters: Vec<char> = LETTERS.chars().collect();
    let (width, height) = picture.dimensions();
    let scale = LOOKED_AT / width.max(height) as f32;
    let size = |length: u32| ((length as f32 * scale) as u32).max(1);
    let small = imageops::resize(&picture, size(width), size(height), imageops::CatmullRom);
    let (wide, high) = (small.width() as f32, small.height() as f32);
    let mut found = Vec::new();
    for top in starts(small.height()) {
        for left in starts(small.width()) {
            let part = imageops::crop_imm(&small, left, top, TILE, TILE).to_image();
            for line in lines_on(&find, &part)? {
                let text = read_line(&reader, &letters, &part, &line)?;
                if !text.is_some_and(|(text, _)| text.chars().any(char::is_alphabetic)) {
                    continue;
                }
                found.push(Writing {
                    x: (line.middle.0 + left as f32) / wide,
                    y: (line.middle.1 + top as f32) / high,
                    along: line.along,
                    length: line.length / high,
                    height: line.height / high,
                });
            }
        }
    }
    Ok(found)
}

fn starts(length: u32) -> impl Iterator<Item = u32> {
    (0..length.saturating_sub(TILE - STEP).max(1)).step_by(STEP as usize)
}

/// Where something is written: a rectangle that may be turned.
#[derive(Debug, Clone, Copy)]
struct Line {
    middle: (f32, f32),
    /// The direction of reading, of length 1.
    along: (f32, f32),
    length: f32,
    height: f32,
}

impl Line {
    fn holds(&self, (x, y): (f32, f32)) -> bool {
        let (dx, dy) = (x - self.middle.0, y - self.middle.1);
        let along = dx * self.along.0 + dy * self.along.1;
        let across = dy * self.along.0 - dx * self.along.1;
        along.abs() <= self.length / 2.0 && across.abs() <= self.height / 2.0
    }
}

/// The three colors from -1 to 1, blue first, as both models learned them.
fn put_pixel(into: &mut NdTensor<f32, 4>, y: usize, x: usize, pixel: [f32; 3]) {
    for (c, value) in pixel.into_iter().rev().enumerate() {
        into[[0, c, y, x]] = value / 127.5 - 1.0;
    }
}

fn lines_on(model: &Model, tile: &RgbImage) -> Result<Vec<Line>, String> {
    let (width, height) = (tile.width() as usize, tile.height() as usize);
    // The model halves the picture five times.
    let whole = |length: usize| length.next_multiple_of(32);
    let mut input = NdTensor::<f32, 4>::zeros([1, 3, whole(height), whole(width)]);
    for (x, y, pixel) in tile.enumerate_pixels() {
        put_pixel(&mut input, y as usize, x as usize, pixel.0.map(f32::from));
    }
    let output = model
        .run_one((&input).into(), None)
        .map_err(|e| e.to_string())?;
    let ink: NdTensor<f32, 4> = output.try_into().map_err(|_| "unexpected output")?;
    let ink = |x: usize, y: usize| ink[[0, 0, y, x]];
    let mut seen = vec![false; width * height];
    let mut lines = Vec::new();
    for start in 0..width * height {
        if seen[start] || ink(start % width, start / width) <= INK {
            continue;
        }
        // Everything that hangs together, letters up to two pixels apart included.
        seen[start] = true;
        let mut points = vec![start];
        let mut at = 0;
        while at < points.len() {
            let (x, y) = (points[at] % width, points[at] / width);
            at += 1;
            for ny in y.saturating_sub(2)..(y + 3).min(height) {
                for nx in x.saturating_sub(2)..(x + 3).min(width) {
                    let next = ny * width + nx;
                    if !seen[next] && ink(nx, ny) > INK {
                        seen[next] = true;
                        points.push(next);
                    }
                }
            }
        }
        let sure = points.iter().map(|p| ink(p % width, p / width));
        let sure = sure.sum::<f32>() / points.len() as f32;
        let corners = hull(
            points
                .iter()
                .map(|p| ((p % width) as f32, (p / width) as f32)),
        );
        let Some(mut line) = smallest_rectangle(&corners) else {
            continue;
        };
        if sure < IS_TEXT || line.height < 3.0 {
            continue;
        }
        // The model marks only the middle of the letters.
        let (l, h) = (line.length, line.height);
        let more = 1.6 * l * h / (2.0 * (l + h));
        line.length += 2.0 * more;
        line.height += 2.0 * more;
        lines.push(line);
    }
    Ok(lines)
}

/// The corners around some points, one after the other.
fn hull(points: impl Iterator<Item = (f32, f32)>) -> Vec<(f32, f32)> {
    let mut points: Vec<_> = points.collect();
    points.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.total_cmp(&b.1)));
    let mut corners: Vec<(f32, f32)> = Vec::new();
    let mut half = |points: &mut dyn Iterator<Item = &(f32, f32)>| {
        let from = corners.len();
        for &p in points {
            while corners.len() >= from + 2 {
                let (a, b) = (corners[corners.len() - 2], corners[corners.len() - 1]);
                if (b.0 - a.0) * (p.1 - a.1) - (b.1 - a.1) * (p.0 - a.0) > 0.0 {
                    break;
                }
                corners.pop();
            }
            corners.push(p);
        }
        corners.pop();
    };
    half(&mut points.iter());
    half(&mut points.iter().rev());
    corners
}

/// The smallest rectangle around the corners lies on one of their sides.
fn smallest_rectangle(corners: &[(f32, f32)]) -> Option<Line> {
    let mut best: Option<Line> = None;
    for (i, a) in corners.iter().enumerate() {
        let b = corners[(i + 1) % corners.len()];
        let side = (b.0 - a.0).hypot(b.1 - a.1);
        if side == 0.0 {
            continue;
        }
        let u = ((b.0 - a.0) / side, (b.1 - a.1) / side);
        let span = |d: (f32, f32)| {
            let each = corners.iter().map(|p| p.0 * d.0 + p.1 * d.1);
            each.fold((f32::MAX, f32::MIN), |(low, high), v| {
                (low.min(v), high.max(v))
            })
        };
        let v = (-u.1, u.0);
        let ((u0, u1), (v0, v1)) = (span(u), span(v));
        let (length, height) = (u1 - u0 + 1.0, v1 - v0 + 1.0);
        if best.is_some_and(|b| b.length * b.height <= length * height) {
            continue;
        }
        let (mu, mv) = ((u0 + u1) / 2.0, (v0 + v1) / 2.0);
        let middle = (u.0 * mu + v.0 * mv, u.1 * mu + v.1 * mv);
        // A single short word can be nearly square: then it is not turned much.
        let turn = height > length * 1.5 || (height > length / 1.5 && u.0.abs() < u.1.abs());
        let (along, length, height) = if turn {
            (v, height, length)
        } else {
            (u, length, height)
        };
        // From left to right, and upwards when it stands.
        let back = along.0 < -0.1 || (along.0.abs() <= 0.1 && along.1 > 0.0);
        let along = if back { (-along.0, -along.1) } else { along };
        best = Some(Line {
            middle,
            along,
            length,
            height,
        });
    }
    best
}

/// What is written there and how sure that is, unless it cannot be read.
fn read_line(
    model: &Model,
    letters: &[char],
    tile: &RgbImage,
    line: &Line,
) -> Result<Option<(String, f32)>, String> {
    let mut best = read_along(model, letters, tile, line)?;
    // What stands can be read from either side.
    if line.along.0.abs() < 0.35 {
        let along = (-line.along.0, -line.along.1);
        let other = read_along(model, letters, tile, &Line { along, ..*line })?;
        if other.1 > best.1 {
            best = other;
        }
    }
    let (text, sure) = best;
    let text = text.trim();
    Ok((sure >= IS_READ && !text.is_empty()).then(|| (text.to_string(), sure)))
}

fn read_along(
    model: &Model,
    letters: &[char],
    tile: &RgbImage,
    line: &Line,
) -> Result<(String, f32), String> {
    const HIGH: usize = 48;
    let step = line.height / HIGH as f32;
    let wide = ((line.length / step) as usize).clamp(8, 2400);
    let mut input = NdTensor::<f32, 4>::zeros([1, 3, HIGH, wide.max(320)]);
    let (along, across) = (line.along, (-line.along.1, line.along.0));
    for y in 0..HIGH {
        for x in 0..wide {
            let u = (x as f32 + 0.5) * line.length / wide as f32 - line.length / 2.0;
            let v = (y as f32 + 0.5) * step - line.height / 2.0;
            let at = |i: fn((f32, f32)) -> f32| i(line.middle) + u * i(along) + v * i(across);
            put_pixel(&mut input, y, x, color_at(tile, at(|p| p.0), at(|p| p.1)));
        }
    }
    let output = model
        .run_one((&input).into(), None)
        .map_err(|e| e.to_string())?;
    let said: NdTensor<f32, 3> = output.try_into().map_err(|_| "unexpected output")?;
    let [_, steps, _] = said.shape();
    let (mut text, mut sure, mut count, mut last) = (String::new(), 0.0, 0, 0);
    for step in 0..steps {
        let row = said.slice((0, step));
        let (best, &value) = row
            .iter()
            .enumerate()
            .max_by(|a, b| a.1.total_cmp(b.1))
            .ok_or("empty output")?;
        // 0 stands for "nothing new here".
        if best != 0 && best != last {
            text.extend(letters.get(best - 1));
            sure += value;
            count += 1;
        }
        last = best;
    }
    Ok((text, sure / count.max(1) as f32))
}

/// The color between the pixels. Beyond the edge it is that of the edge.
fn color_at(tile: &RgbImage, x: f32, y: f32) -> [f32; 3] {
    let x = x.clamp(0.0, tile.width() as f32 - 1.0);
    let y = y.clamp(0.0, tile.height() as f32 - 1.0);
    let (x0, y0) = (x as u32, y as u32);
    let (x1, y1) = (
        (x0 + 1).min(tile.width() - 1),
        (y0 + 1).min(tile.height() - 1),
    );
    let (fx, fy) = (x - x0 as f32, y - y0 as f32);
    let get = |x, y| tile.get_pixel(x, y).0.map(f32::from);
    let (a, b, c, d) = (get(x0, y0), get(x1, y0), get(x0, y1), get(x1, y1));
    std::array::from_fn(|i| {
        (a[i] * (1.0 - fx) + b[i] * fx) * (1.0 - fy) + (c[i] * (1.0 - fx) + d[i] * fx) * fy
    })
}
