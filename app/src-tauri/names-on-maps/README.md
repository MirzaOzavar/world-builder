# The models that read names on a map

`find.onnx` finds where something is written on a picture and `read.onnx` reads it. Both are PP-OCRv6 "small" of
[PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) by Baidu, in the ONNX form that
[RapidOCR](https://github.com/RapidAI/RapidOCR) 3.10.1 distributes. They are licensed under the Apache License 2.0
(see `LICENSE`), as RapidOCR's notice about its models says.

**Changed here**, by `make-smaller.py`: the weights are kept in half precision, and the second model can only answer
with Latin and Greek letters, digits and some signs. `letters.txt` has these in its order. Together they take 11 MB
instead of 31.

`../src/map_names.rs` uses them, with the runtime [rten](https://github.com/robertknight/rten). They run on the
user's computer; no picture is sent anywhere.
