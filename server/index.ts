import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, {type Request, type Response} from 'express';
import multer from 'multer';
import {OUT, PORT, UPLOADS} from './paths';
import {probe} from './probe';
import {
  findRecordByFingerprint,
  readLines,
  readRecord,
  readWords,
  saveLines,
  saveRecord,
  saveWords,
  type VideoRecord,
} from './records';
import {getJob, startRender} from './render';
import {transcribeVideo} from './whisper';

fs.mkdirSync(UPLOADS, {recursive: true});
fs.mkdirSync(OUT, {recursive: true});

const app = express();

app.use((_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  next();
});
app.use(express.json({limit: '50mb'}));
app.use('/uploads', express.static(UPLOADS));
app.use('/out', express.static(OUT));

type UploadRequest = Request & {videoId?: string};

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS,
    filename: (req, file, cb) => {
      const id = randomUUID();
      (req as unknown as UploadRequest).videoId = id;
      const ext = path.extname(file.originalname).toLowerCase() || '.mp4';
      cb(null, `${id}${ext}`);
    },
  }),
  limits: {fileSize: 2 * 1024 ** 3},
});

const fail = (res: Response, err: unknown, status = 500) => {
  console.error(err);
  res.status(status).json({error: err instanceof Error ? err.message : String(err)});
};

const MAX_FINGERPRINT_LENGTH = 500;

const readFingerprint = (value: unknown) =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_FINGERPRINT_LENGTH ? value : undefined;

// Lets the app skip uploading a video it already sent (and get its saved edits back).
app.get('/api/videos', (req, res) => {
  const fingerprint = readFingerprint(req.query.fingerprint);
  if (!fingerprint) return fail(res, new Error('Falta la huella del vídeo.'), 400);
  const record = findRecordByFingerprint(fingerprint);
  if (!record) return res.status(404).json({error: 'Vídeo no encontrado.'});
  res.json(record);
});

app.post('/api/upload', upload.single('video'), async (req, res) => {
  try {
    const {file, videoId} = req as UploadRequest;
    if (!file || !videoId) return fail(res, new Error('No se ha recibido ningún vídeo.'), 400);
    const meta = await probe(file.path);
    const record: VideoRecord = {
      id: videoId,
      fileName: file.filename,
      originalName: file.originalname,
      fingerprint: readFingerprint(req.body?.fingerprint),
      meta,
    };
    saveRecord(record);
    res.json(record);
  } catch (err) {
    fail(res, err);
  }
});

app.post('/api/transcribe', async (req, res) => {
  try {
    const record = readRecord(req.body?.id);
    const saved = readWords(record.id);
    if (saved) return res.json({captions: saved});
    console.log(`Transcribiendo ${record.originalName}…`);
    const captions = await transcribeVideo(path.join(UPLOADS, record.fileName));
    saveWords(record.id, captions);
    res.json({captions});
  } catch (err) {
    fail(res, err);
  }
});

app.get('/api/videos/:id/lines', (req, res) => {
  try {
    const record = readRecord(req.params.id);
    const lines = readLines(record.id);
    if (!lines) return res.status(404).json({error: 'Aún no hay cambios guardados.'});
    res.json({lines});
  } catch (err) {
    fail(res, err, 400);
  }
});

app.put('/api/videos/:id/lines', (req, res) => {
  try {
    const record = readRecord(req.params.id);
    const lines: unknown = req.body?.lines;
    if (!Array.isArray(lines)) return fail(res, new Error('Faltan las líneas.'), 400);
    saveLines(record.id, lines);
    res.json({ok: true});
  } catch (err) {
    fail(res, err, 400);
  }
});

app.post('/api/render', (req, res) => {
  try {
    const record = readRecord(req.body?.id);
    const {lines, style} = req.body ?? {};
    if (!Array.isArray(lines) || !style) return fail(res, new Error('Faltan subtítulos o estilo.'), 400);
    res.json({jobId: startRender(record, lines, style)});
  } catch (err) {
    fail(res, err);
  }
});

app.get('/api/render/:jobId', (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return fail(res, new Error('Render no encontrado.'), 404);
  res.json(job);
});

app.listen(PORT, () => {
  console.log(`Servidor listo en http://localhost:${PORT} — abre la app en http://localhost:5173`);
});
