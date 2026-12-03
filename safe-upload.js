// Utilitaire de téléversement sécurisé sans dépendance externe (magic bytes, taille bornée, isolation disque)
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_BYTES = 3 * 1024 * 1024; // 3 Mo maximum

function getUploadDir() {
  const dbPath = process.env.DB_PATH;
  const base = dbPath && dbPath !== ':memory:' ? path.dirname(dbPath) : __dirname;
  const dir = path.join(base, 'uploads');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function detectFileType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 &&
      buf[4] === 0x0D && buf[5] === 0x0A && buf[6] === 0x1A && buf[7] === 0x0A) {
    return { ext: '.png', mime: 'image/png', inline: true };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) {
    return { ext: '.jpg', mime: 'image/jpeg', inline: true };
  }
  // WEBP: RIFF....WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { ext: '.webp', mime: 'image/webp', inline: true };
  }
  // PDF: %PDF-
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { ext: '.pdf', mime: 'application/pdf', inline: false };
  }
  return null;
}

function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    const m = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
    if (!m) return reject(Object.assign(new Error('Boundary manquant.'), { status: 400 }));
    const boundary = m[1] || m[2];
    if (!boundary || boundary.length > 120) return reject(Object.assign(new Error('Boundary invalide.'), { status: 400 }));

    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > MAX_BYTES) {
        req.destroy();
        reject(Object.assign(new Error('Fichier trop volumineux (3 Mo max).'), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', err => reject(err));
    req.on('end', () => {
      try {
        const body = Buffer.concat(chunks);
        const sep = Buffer.from('--' + boundary);
        const fields = {};
        let file = null;
        let start = body.indexOf(sep);
        let partsCount = 0;

        while (start !== -1 && partsCount < 16) {
          partsCount++;
          const partStart = start + sep.length;
          if (body.subarray(partStart, partStart + 2).equals(Buffer.from('--'))) break;
          const headerStart = body.subarray(partStart, partStart + 2).equals(Buffer.from('\r\n')) ? partStart + 2 : partStart;
          const headerEnd = body.indexOf(Buffer.from('\r\n\r\n'), headerStart);
          if (headerEnd === -1) break;
          const nextSep = body.indexOf(sep, headerEnd + 4);
          if (nextSep === -1) break;

          const headersStr = body.subarray(headerStart, headerEnd).toString('utf8');
          let contentEnd = nextSep;
          if (body.subarray(contentEnd - 2, contentEnd).equals(Buffer.from('\r\n'))) contentEnd -= 2;
          const content = body.subarray(headerEnd + 4, contentEnd);

          const nameMatch = /name="([^"]{1,64})"/.exec(headersStr);
          if (nameMatch) {
            const fieldName = nameMatch[1];
            const fileMatch = /filename="([^"]{0,240})"/.exec(headersStr);
            if (fileMatch) {
              if (content.length > 0 && !file) {
                file = {
                  fieldName,
                  originalName: path.basename(fileMatch[1]).replace(/[\r\n"]/g, '_').slice(0, 160),
                  buffer: content
                };
              }
            } else {
              fields[fieldName] = content.toString('utf8');
            }
          }
          start = nextSep;
        }
        resolve({ fields, file });
      } catch (err) {
        reject(Object.assign(new Error('Formulaire multipart invalide.'), { status: 400 }));
      }
    });
  });
}

function saveUploadedFile(file) {
  if (!file || !file.buffer || file.buffer.length === 0) return null;
  const detected = detectFileType(file.buffer);
  if (!detected) return null;
  const id = crypto.randomBytes(16).toString('hex') + detected.ext;
  const dir = getUploadDir();
  const fullPath = path.join(dir, id);
  fs.writeFileSync(fullPath, file.buffer, { mode: 0o600 });
  return {
    storedName: id,
    originalName: file.originalName || ('fichier' + detected.ext),
    mimeType: detected.mime,
    size: file.buffer.length,
    inline: detected.inline
  };
}

function removeUploadedFile(storedName) {
  if (!storedName || !/^[a-f0-9]{32}\.(png|jpg|webp|pdf)$/.test(storedName)) return;
  const fullPath = path.join(getUploadDir(), storedName);
  try { fs.unlinkSync(fullPath); } catch (_) {}
}

function resolveUploadedFile(storedName) {
  if (!storedName || !/^[a-f0-9]{32}\.(png|jpg|webp|pdf)$/.test(storedName)) return null;
  const fullPath = path.join(getUploadDir(), storedName);
  if (!fs.existsSync(fullPath)) return null;
  return fullPath;
}

module.exports = { parseMultipart, saveUploadedFile, removeUploadedFile, resolveUploadedFile, detectFileType };
