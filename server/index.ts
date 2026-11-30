import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, {type NextFunction, type Request, type Response} from 'express';
import multer from 'multer';
import {AppError} from './errors';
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
import {cancelTranscription, getTranscription, startTranscription} from './transcription';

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

const NOT_FOUND = 404;
const SERVER_ERROR = 500;

const fail = (res: Response, err: unknown, status = SERVER_ERROR) => {
  console.error(err);
  if (err instanceof AppError) return res.status(err.status).json({error: err.message, code: err.code});
  res.status(status).json({error: err instanceof Error ? err.message : String(err)});
};

const MAX_FINGERPRINT_LENGTH = 500;

const readFingerprint = (value: unknown) =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_FINGERPRINT_LENGTH ? value : undefined;

// Lets the app skip uploading a video it already sent (and get its saved edits back).
app.get('/api/videos', (req, res) => {
  const fingerprint = readFingerprint(req.query.fingerprint);
  if (!fingerprint) return fail(res, new AppError('missingFingerprint', 'Missing video fingerprint.'));
  const record = findRecordByFingerprint(fingerprint);
  if (!record) return res.status(NOT_FOUND).json({error: 'Video not found.'});
  res.json(record);
});

app.post('/api/upload', upload.single('video'), async (req, res) => {
  try {
    const {file, videoId} = req as UploadRequest;
    if (!file || !videoId) return fail(res, new AppError('noVideoReceived', 'No video received.'));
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
    res.json({jobId: startTranscription(record)});
  } catch (err) {
    fail(res, err);
  }
});

app.get('/api/transcribe/:jobId', (req, res) => {
  const job = getTranscription(req.params.jobId);
  if (!job) return fail(res, new AppError('transcriptionNotFound', 'Transcription not found.', NOT_FOUND));
  res.json(job);
});

app.delete('/api/transcribe/:jobId', (req, res) => {
  if (!cancelTranscription(req.params.jobId)) {
    return fail(res, new AppError('transcriptionNotFound', 'Transcription not found.', NOT_FOUND));
  }
  res.json({ok: true});
});

app.get('/api/videos/:id/lines', (req, res) => {
  try {
    const record = readRecord(req.params.id);
    const lines = readLines(record.id);
    if (!lines) return res.status(NOT_FOUND).json({error: 'No saved edits yet.'});
    res.json({lines});
  } catch (err) {
    fail(res, err);
  }
});

app.put('/api/videos/:id/lines', (req, res) => {
  try {
    const record = readRecord(req.params.id);
    const lines: unknown = req.body?.lines;
    if (!Array.isArray(lines)) return fail(res, new AppError('missingLines', 'Missing lines.'));
    saveLines(record.id, lines);
    res.json({ok: true});
  } catch (err) {
    fail(res, err);
  }
});

app.post('/api/render', (req, res) => {
  try {
    const record = readRecord(req.body?.id);
    const {lines, style} = req.body ?? {};
    if (!Array.isArray(lines) || !style) return fail(res, new AppError('missingCaptionsOrStyle', 'Missing captions or style.'));
    res.json({jobId: startRender(record, lines, style)});
  } catch (err) {
    fail(res, err);
  }
});

app.get('/api/render/:jobId', (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return fail(res, new AppError('renderNotFound', 'Render not found.', NOT_FOUND));
  res.json(job);
});

// Multer reports a file over the size limit here, before the upload route runs.
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    return fail(res, new AppError('fileTooLarge', 'The video is over 2 GB.'));
  }
  fail(res, err);
});

app.listen(PORT, () => {
  console.log(`Servidor listo en http://localhost:${PORT} — abre la app en http://localhost:5173`);
});
