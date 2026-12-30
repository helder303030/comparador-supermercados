# Bibliotecas externas

- `firebase.min.js`: firebase 11.10.0 (Apache-2.0), com app, auth e firestore. Gerado com esbuild (`--bundle --minify --format=esm`) a partir de um ficheiro que reexporta só as funções usadas em `app/nuvem.js`.
- `pdf.min.mjs` e `pdf.worker.min.mjs`: pdfjs-dist 4.10.38, versão legacy (Apache-2.0, ver `LICENSE-pdfjs`).
- `zxing-ean.min.js`: @zxing/library 0.23.0 (Apache-2.0, ver `LICENSE-zxing`), só com os leitores EAN-13 e EAN-8. Gerado com esbuild (`--bundle --minify --format=esm --target=safari15`) a partir de um ficheiro que exporta `decifrar(cinzentos, largura, altura)`.
- `ocr/`: tesseract.js e tesseract.js-core 7.0.0 (Apache-2.0, ver `ocr/LICENSE`) e os dados de português `@tesseract.js-data/por` 1.0.0, versão `4.0.0_best_int` (MIT). Lê fotografias de faturas no próprio aparelho. Só se descarrega quando se usa.
