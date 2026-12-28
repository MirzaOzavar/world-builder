//! Small versions of pictures. A list with many of them would otherwise read each
//! one in full size, which a photograph makes slow. They are kept in the folder for
//! what can be made again, and are no part of the world.

use image::codecs::jpeg::JpegEncoder;
use image::{DynamicImage, ImageDecoder, ImageError, ImageFormat, ImageReader, imageops};
use std::fs;
use std::io::Cursor;
use std::path::PathBuf;
use std::sync::Mutex;
use uuid::Uuid;

/// A small one still covers this many points, enough for a sharp screen.
const COVERS: (u32, u32) = (360, 230);
const QUALITY: u8 = 84;

pub struct SmallImages {
    dir: PathBuf,
    /// One is made after the other. A large photograph takes much memory, and a list
    /// asks for many at once.
    making: Mutex<()>,
}

impl SmallImages {
    pub fn new(dir: PathBuf) -> SmallImages {
        SmallImages {
            dir,
            making: Mutex::new(()),
        }
    }

    /// The small version of the image with this name, which never changes. `read`
    /// gives the image itself; it is used as it is if it cannot be made smaller.
    pub fn get(&self, name: &str, read: impl FnOnce() -> Option<Vec<u8>>) -> Option<Vec<u8>> {
        let file = self.dir.join(name);
        if let Ok(known) = fs::read(&file) {
            return Some(known);
        }
        let _one = self.making.lock().unwrap_or_else(|e| e.into_inner());
        if let Ok(known) = fs::read(&file) {
            return Some(known);
        }
        let image = read()?;
        let Ok(small) = smaller(&image) else {
            return Some(image);
        };
        // Under another name first, so that half of one is never read. Without room
        // on the disk it is made again next time.
        let part = self.dir.join(Uuid::new_v4().to_string());
        let kept = fs::create_dir_all(&self.dir)
            .and_then(|()| fs::write(&part, &small))
            .and_then(|()| fs::rename(&part, &file));
        if kept.is_err() {
            let _ = fs::remove_file(&part);
        }
        Some(small)
    }
}

fn smaller(bytes: &[u8]) -> Result<Vec<u8>, ImageError> {
    let mut decoder = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()?
        .into_decoder()?;
    // A telephone keeps how it was held beside the picture.
    let turned = decoder.orientation()?;
    let mut image = DynamicImage::from_decoder(decoder)?;
    image.apply_orientation(turned);
    let (width, height) = (f64::from(image.width()), f64::from(image.height()));
    let scale = (f64::from(COVERS.0) / width).max(f64::from(COVERS.1) / height);
    if scale < 1.0 {
        let to = |length: f64| (length * scale).round().max(1.0) as u32;
        image = DynamicImage::from(imageops::thumbnail(&image, to(width), to(height)));
    }
    let mut small = vec![];
    if image.color().has_alpha() && image.to_rgba8().pixels().any(|p| p[3] < 255) {
        image.write_to(&mut Cursor::new(&mut small), ImageFormat::Png)?;
    } else {
        JpegEncoder::new_with_quality(&mut small, QUALITY).encode_image(&image.to_rgb8())?;
    }
    Ok(small)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};

    fn png(width: u32, height: u32, color: [u8; 4]) -> Vec<u8> {
        let mut bytes = vec![];
        DynamicImage::from(RgbaImage::from_pixel(width, height, Rgba(color)))
            .write_to(&mut Cursor::new(&mut bytes), ImageFormat::Png)
            .unwrap();
        bytes
    }

    fn size(bytes: &[u8]) -> (u32, u32) {
        let image = image::load_from_memory(bytes).unwrap();
        (image.width(), image.height())
    }

    #[test]
    fn a_large_picture_becomes_small_once() {
        let dir = tempfile::tempdir().unwrap();
        let images = SmallImages::new(dir.path().join("small"));
        let wide = png(1800, 460, [200, 30, 30, 255]);
        let small = images.get("wide", || Some(wide)).unwrap();
        assert_eq!(size(&small), (900, 230));
        assert_eq!(image::guess_format(&small).unwrap(), ImageFormat::Jpeg);
        // The second time nobody reads the large one.
        let again = images.get("wide", || panic!("it is there")).unwrap();
        assert_eq!(again, small);
        let high = png(720, 2000, [200, 30, 30, 255]);
        assert_eq!(
            size(&images.get("high", || Some(high)).unwrap()),
            (360, 1000)
        );
    }

    #[test]
    fn what_can_be_seen_through_stays_so_and_nothing_grows() {
        let dir = tempfile::tempdir().unwrap();
        let images = SmallImages::new(dir.path().into());
        let sign = png(40, 30, [0, 0, 0, 0]);
        let small = images.get("sign", || Some(sign)).unwrap();
        assert_eq!(size(&small), (40, 30));
        assert_eq!(image::guess_format(&small).unwrap(), ImageFormat::Png);
    }

    #[test]
    fn a_picture_that_cannot_be_read_is_given_as_it_is() {
        let dir = tempfile::tempdir().unwrap();
        let images = SmallImages::new(dir.path().into());
        let odd = b"not a picture".to_vec();
        assert_eq!(images.get("odd", || Some(odd.clone())), Some(odd));
        assert_eq!(images.get("gone", || None), None);
    }
}
