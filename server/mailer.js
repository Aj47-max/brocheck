import net from 'node:net';
import tls from 'node:tls';

function encodeBase64(str) {
  return Buffer.from(str, 'utf8').toString('base64');
}

function sendSmtpCommand(socket, cmd) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const onData = (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/).filter(Boolean);
      const last = lines[lines.length - 1] || '';
      if (/^\d{3}\s/.test(last)) {
        socket.off('data', onData);
        socket.off('error', onError);
        const code = Number(last.slice(0, 3));
        if (code >= 400) {
          reject(new Error(`SMTP ${code}: ${last}`));
        } else {
          resolve(buffer);
        }
      }
    };
    const onError = (err) => {
      socket.off('data', onData);
      reject(err);
    };
    socket.on('data', onData);
    socket.once('error', onError);
    if (cmd !== null) {
      socket.write(cmd + '\r\n');
    }
  });
}

async function sendViaSmtps({ host, port, user, pass, from, to, subject, text, html }) {
  const socket = tls.connect({ host, port: Number(port) || 465, servername: host });
  await new Promise((resolve, reject) => {
    socket.once('secureConnect', resolve);
    socket.once('error', reject);
  });

  try {
    await sendSmtpCommand(socket, null);
    await sendSmtpCommand(socket, 'EHLO brocheck.local');
    await sendSmtpCommand(socket, 'AUTH LOGIN');
    await sendSmtpCommand(socket, encodeBase64(user));
    await sendSmtpCommand(socket, encodeBase64(pass));
    await sendSmtpCommand(socket, `MAIL FROM:<${from}>`);
    await sendSmtpCommand(socket, `RCPT TO:<${to}>`);
    await sendSmtpCommand(socket, 'DATA');

    const boundary = `bc_${Date.now()}`;
    const raw = [
      `From: BroCheck <${from}>`,
      `To: <${to}>`,
      `Subject: ${subject}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      text,
      `--${boundary}`,
      'Content-Type: text/html; charset=utf-8',
      '',
      html,
      `--${boundary}--`,
      '.',
    ].join('\r\n');

    await sendSmtpCommand(socket, raw);
    await sendSmtpCommand(socket, 'QUIT');
  } finally {
    socket.end();
  }
}

async function sendViaStartTls({ host, port, user, pass, from, to, subject, text, html }) {
  const plain = net.connect({ host, port: Number(port) || 587 });
  await new Promise((resolve, reject) => {
    plain.once('connect', resolve);
    plain.once('error', reject);
  });

  await sendSmtpCommand(plain, null);
  await sendSmtpCommand(plain, 'EHLO brocheck.local');
  await sendSmtpCommand(plain, 'STARTTLS');

  const socket = tls.connect({ socket: plain, servername: host });
  await new Promise((resolve, reject) => {
    socket.once('secureConnect', resolve);
    socket.once('error', reject);
  });

  try {
    await sendSmtpCommand(socket, 'EHLO brocheck.local');
    await sendSmtpCommand(socket, 'AUTH LOGIN');
    await sendSmtpCommand(socket, encodeBase64(user));
    await sendSmtpCommand(socket, encodeBase64(pass));
    await sendSmtpCommand(socket, `MAIL FROM:<${from}>`);
    await sendSmtpCommand(socket, `RCPT TO:<${to}>`);
    await sendSmtpCommand(socket, 'DATA');

    const boundary = `bc_${Date.now()}`;
    const raw = [
      `From: BroCheck <${from}>`,
      `To: <${to}>`,
      `Subject: ${subject}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      text,
      `--${boundary}`,
      'Content-Type: text/html; charset=utf-8',
      '',
      html,
      `--${boundary}--`,
      '.',
    ].join('\r\n');

    await sendSmtpCommand(socket, raw);
    await sendSmtpCommand(socket, 'QUIT');
  } finally {
    socket.end();
  }
}

export async function sendOtpEmail({ to, otp, mailConfig = {} }) {
  const resendKey = process.env.RESEND_API_KEY || mailConfig.resendApiKey || '';
  const smtpHost = process.env.SMTP_HOST || mailConfig.smtpHost || '';
  const smtpPort = Number(process.env.SMTP_PORT || mailConfig.smtpPort || 465);
  const smtpUser = process.env.SMTP_USER || mailConfig.smtpUser || '';
  const smtpPass = process.env.SMTP_PASS || mailConfig.smtpPass || '';
  const fromEmail = process.env.MAIL_FROM || mailConfig.fromEmail || smtpUser || 'onboarding@resend.dev';

  const subject = `BroCheck Password Reset Code: ${otp}`;
  const text = `Your BroCheck password reset OTP is ${otp}. Valid for 10 minutes.`;
  const html = `
    <div style="font-family:sans-serif;background:#07090E;color:#F8FAFC;padding:24px;border-radius:16px">
      <h2 style="color:#C8FF3D;margin:0 0 8px">BroCheck Security</h2>
      <p>Use this 6-digit code to reset your password (valid for 10 minutes):</p>
      <div style="font-size:30px;font-weight:800;letter-spacing:6px;color:#C8FF3D;padding:12px 0">${otp}</div>
      <p style="color:#94A3B8;font-size:12px">If you didn't request this, ignore this email.</p>
    </div>
  `;

  if (resendKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: fromEmail, to: [to], subject, html, text }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Resend API error: ${err}`);
    }
    return { sent: true, provider: 'resend' };
  }

  if (smtpHost && smtpUser && smtpPass) {
    if (smtpPort === 465) {
      await sendViaSmtps({ host: smtpHost, port: smtpPort, user: smtpUser, pass: smtpPass, from: fromEmail, to, subject, text, html });
    } else {
      await sendViaStartTls({ host: smtpHost, port: smtpPort, user: smtpUser, pass: smtpPass, from: fromEmail, to, subject, text, html });
    }
    return { sent: true, provider: 'smtp' };
  }

  return { sent: false, provider: 'demo' };
}
