//! Taking out of a picture what programs and cameras wrote into it beside what is seen:
//! where and when it was taken, who made it, what it was called. Its points stay as they
//! were. The profile of its colors goes too, since a name can be in it, so colors that
//! only some screens have look a little paler.

/// The picture without such remarks. Nothing if it is no PNG, JPEG or WebP, or damaged.
pub(crate) fn without_remarks(picture: &[u8]) -> Option<Vec<u8>> {
    match picture {
        [0x89, b'P', b'N', b'G', b'\r', b'\n', 0x1a, b'\n', ..] => png(picture),
        [0xff, 0xd8, ..] => jpeg(picture),
        [
            b'R',
            b'I',
            b'F',
            b'F',
            _,
            _,
            _,
            _,
            b'W',
            b'E',
            b'B',
            b'P',
            ..,
        ] => webp(picture),
        _ => None,
    }
}

/// What a PNG needs to look the same, also if it moves.
const PNG_PARTS: [&[u8]; 14] = [
    b"IHDR", b"PLTE", b"IDAT", b"IEND", b"tRNS", b"gAMA", b"cHRM", b"sRGB", b"cICP", b"sBIT",
    b"bKGD", b"acTL", b"fcTL", b"fdAT",
];

fn png(picture: &[u8]) -> Option<Vec<u8>> {
    let mut clean = picture[..8].to_vec();
    let mut at = 8;
    loop {
        let length = u32::from_be_bytes(picture.get(at..at + 4)?.try_into().ok()?) as usize;
        let end = at.checked_add(length)?.checked_add(12)?;
        let part = picture.get(at..end)?;
        let kind = &part[4..8];
        if PNG_PARTS.contains(&kind) {
            clean.extend_from_slice(part);
        }
        if kind == b"IEND" {
            // What follows is not seen.
            return Some(clean);
        }
        at = end;
    }
}

fn jpeg(picture: &[u8]) -> Option<Vec<u8>> {
    let mut clean = vec![0xff, 0xd8];
    let mut turned = None;
    let mut body = vec![];
    let mut at = 2;
    loop {
        // Any number of these may stand before a marker.
        while picture.get(at)? == &0xff && picture.get(at + 1)? == &0xff {
            at += 1;
        }
        if picture[at] != 0xff {
            return None;
        }
        let marker = picture[at + 1];
        if marker == 0xd9 {
            body.extend([0xff, 0xd9]);
            break;
        }
        let length = u16::from_be_bytes(picture.get(at + 2..at + 4)?.try_into().ok()?) as usize;
        if length < 2 {
            return None;
        }
        let part = picture.get(at..at + 2 + length)?;
        at += part.len();
        match marker {
            0xe1 if part[4..].starts_with(b"Exif\0\0") => {
                turned = turned.or_else(|| orientation(&part[10..]));
            }
            // How the colors were written, without which they would be wrong.
            0xee if part[4..].starts_with(b"Adobe") => body.extend_from_slice(part),
            0xe0..=0xef | 0xfe => {}
            _ => body.extend_from_slice(part),
        }
        if marker == 0xda {
            // The points themselves, up to the next real marker.
            let start = at;
            while !(picture.get(at)? == &0xff
                && !matches!(picture.get(at + 1)?, 0x00 | 0xff | 0xd0..=0xd7))
            {
                at += 1;
            }
            body.extend_from_slice(&picture[start..at]);
        }
    }
    // A telephone keeps beside the picture how it was held.
    if let Some(turned) = turned.filter(|t| (2..=8).contains(t)) {
        clean.extend([0xff, 0xe1, 0, 34]);
        clean.extend(b"Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0");
        clean.extend([turned as u8, 0, 0, 0, 0, 0, 0]);
    }
    clean.extend(body);
    Some(clean)
}

/// How the picture has to be turned, as the remarks of a camera say it.
fn orientation(tiff: &[u8]) -> Option<u16> {
    let little = tiff.starts_with(b"II");
    let two = |at: usize| {
        let bytes: [u8; 2] = tiff.get(at..at.checked_add(2)?)?.try_into().ok()?;
        Some(match little {
            true => u16::from_le_bytes(bytes),
            false => u16::from_be_bytes(bytes),
        })
    };
    let four = |at: usize| {
        let (a, b) = (two(at)? as usize, two(at + 2)? as usize);
        Some(if little { a | b << 16 } else { a << 16 | b })
    };
    let list = four(4)?;
    (0..two(list)? as usize)
        .map(|n| list + 2 + n * 12)
        .find(|at| two(*at) == Some(0x0112))
        .and_then(|at| two(at + 8))
}

fn webp(picture: &[u8]) -> Option<Vec<u8>> {
    let mut clean = picture[..12].to_vec();
    let end = 8 + u32::from_le_bytes(picture[4..8].try_into().ok()?) as usize;
    let picture = picture.get(..end)?;
    let mut at = 12;
    while at < end {
        let length = u32::from_le_bytes(picture.get(at + 4..at + 8)?.try_into().ok()?) as usize;
        // Some programs forget the last filler.
        let full = (at + 8 + length + length % 2).min(end);
        let part = picture.get(at..full).filter(|p| p.len() >= 8 + length)?;
        at = full;
        match &part[..4] {
            b"VP8X" => {
                let start = clean.len();
                clean.extend_from_slice(part);
                // It no longer says that there are remarks or a description of its colors.
                *clean.get_mut(start + 8)? &= !(0x04 | 0x08 | 0x20);
            }
            b"VP8 " | b"VP8L" | b"ALPH" | b"ANIM" | b"ANMF" => clean.extend_from_slice(part),
            _ => {}
        }
        if clean.len() % 2 == 1 {
            clean.push(0);
        }
    }
    let length = u32::try_from(clean.len() - 8).ok()?;
    clean[4..8].copy_from_slice(&length.to_le_bytes());
    Some(clean)
}

#[cfg(test)]
mod tests {
    use super::*;

    const REMARK: &[u8] = b"Taken in the secret cellar";

    fn has_remark(picture: &[u8]) -> bool {
        picture.windows(REMARK.len()).any(|w| w == REMARK)
    }

    fn png_part(kind: &[u8], data: &[u8]) -> Vec<u8> {
        let length = (data.len() as u32).to_be_bytes();
        [&length[..], kind, data, &[0; 4]].concat()
    }

    fn jpeg_part(marker: u8, data: &[u8]) -> Vec<u8> {
        let length = (data.len() as u16 + 2).to_be_bytes();
        [&[0xff, marker], &length[..], data].concat()
    }

    #[test]
    fn a_png_keeps_only_what_is_seen() {
        let start = b"\x89PNG\r\n\x1a\n".to_vec();
        let parts = |more: &[(&[u8], &[u8])]| {
            let first = [(&b"IHDR"[..], &b"size"[..])];
            let all = first.iter().chain(more);
            all.flat_map(|(kind, data)| png_part(kind, data))
                .collect::<Vec<u8>>()
        };
        let seen: &[(&[u8], &[u8])] = &[(b"tRNS", b"see"), (b"IDAT", b"points"), (b"IEND", b"")];
        let mut more = vec![(&b"tEXt"[..], REMARK), (b"eXIf", REMARK), (b"iCCP", REMARK)];
        more.extend(seen);
        let full = [start.clone(), parts(&more), REMARK.to_vec()].concat();
        assert!(has_remark(&full));
        assert_eq!(without_remarks(&full), Some([start, parts(seen)].concat()));
        // One that ends in the middle is not given away half checked.
        assert_eq!(without_remarks(&full[..40]), None);
    }

    #[test]
    fn a_jpeg_keeps_how_it_was_held() {
        for (little, turned) in [(true, 6), (false, 8), (false, 1)] {
            let tag = match little {
                true => vec![
                    b"II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0".to_vec(),
                    vec![turned, 0, 0, 0],
                ],
                false => vec![
                    b"MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01".to_vec(),
                    vec![0, turned, 0, 0],
                ],
            };
            let exif = [&b"Exif\0\0"[..], &tag.concat(), REMARK].concat();
            let points = [1, 0xff, 0x00, 2, 0xff, 0xd3, 3];
            let full = [
                &[0xff, 0xd8][..],
                &jpeg_part(0xe1, &exif),
                &jpeg_part(0xe1, REMARK),
                &jpeg_part(0xed, REMARK),
                &jpeg_part(0xfe, REMARK),
                &jpeg_part(0xee, b"Adobe"),
                &jpeg_part(0xdb, b"table"),
                &jpeg_part(0xda, b"scan"),
                &points,
                &jpeg_part(0xfe, REMARK),
                &jpeg_part(0xda, b"more"),
                &points,
                &[0xff, 0xd9],
                REMARK,
            ]
            .concat();
            let clean = without_remarks(&full).unwrap();
            assert!(!has_remark(&clean));
            let seen = [
                &jpeg_part(0xee, b"Adobe")[..],
                &jpeg_part(0xdb, b"table"),
                &jpeg_part(0xda, b"scan"),
                &points,
                &jpeg_part(0xda, b"more"),
                &points,
                &[0xff, 0xd9],
            ]
            .concat();
            assert!(clean.ends_with(&seen));
            let before = &clean[2..clean.len() - seen.len()];
            match turned {
                1 => assert!(before.is_empty()),
                _ => assert_eq!(orientation(&before[10..]), Some(turned.into())),
            }
            // What it says of its own length holds.
            assert_eq!(without_remarks(&clean), Some(clean));
        }
    }

    #[test]
    fn a_webp_no_longer_says_that_there_are_remarks() {
        let part = |kind: &[u8], data: &[u8]| {
            let length = (data.len() as u32).to_le_bytes();
            let filler = &[0][..data.len() % 2];
            [kind, &length[..], data, filler].concat()
        };
        let whole = |parts: &[Vec<u8>]| {
            let inside = [&b"WEBP"[..], &parts.concat()].concat();
            [b"RIFF", &(inside.len() as u32).to_le_bytes()[..], &inside].concat()
        };
        let full = whole(&[
            part(b"VP8X", &[0x3c, 0, 0, 0, 1, 0, 0, 1, 0, 0]),
            part(b"ICCP", REMARK),
            part(b"VP8 ", b"odd"),
            part(b"EXIF", REMARK),
            part(b"XMP ", REMARK),
        ]);
        let clean = whole(&[
            part(b"VP8X", &[0x10, 0, 0, 0, 1, 0, 0, 1, 0, 0]),
            part(b"VP8 ", b"odd"),
        ]);
        assert_eq!(without_remarks(&full), Some(clean.clone()));
        assert_eq!(without_remarks(&[&full[..], REMARK].concat()), Some(clean));
        assert_eq!(without_remarks(b"<svg>a name</svg>"), None);
    }
}
