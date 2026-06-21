import fs from 'fs'
import path from 'path'
import nodemailer from 'nodemailer'

function buildTransport(smtp) {
  if (!smtp || !smtp.host || !smtp.user) {
    throw new Error('Faltan datos de SMTP. Configúralos en Ajustes.')
  }
  return nodemailer.createTransport({
    host: smtp.host,
    port: Number(smtp.port) || 587,
    secure: !!smtp.secure, // true para puerto 465
    auth: { user: smtp.user, pass: smtp.password }
  })
}

/** Verifica la conexión SMTP. Devuelve true o lanza error legible. */
export async function verifySmtp(smtp) {
  const transport = buildTransport(smtp)
  await transport.verify()
  return true
}

/**
 * Envía un archivo al Kindle por email.
 * El remitente debe estar autorizado en Amazon (lista de correos aprobados).
 */
export async function sendToKindle({ filePath, kindleEmail, smtp }) {
  if (!kindleEmail) {
    throw new Error('No has configurado el email de tu Kindle en Ajustes.')
  }
  if (!fs.existsSync(filePath)) {
    throw new Error('El archivo a enviar no existe: ' + filePath)
  }

  const transport = buildTransport(smtp)
  const fileName = path.basename(filePath)
  const from = smtp.from || smtp.user

  await transport.sendMail({
    from,
    to: kindleEmail,
    subject: fileName,
    text: 'Enviado automáticamente por KindleHub.',
    attachments: [{ filename: fileName, path: filePath }]
  })

  return true
}
