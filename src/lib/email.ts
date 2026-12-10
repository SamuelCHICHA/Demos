import nodemailer from "nodemailer";

const smtpUrl = process.env.SMTP_URL;
const from = process.env.EMAIL_FROM ?? "Demos <no-reply@demos.localhost>";

// In development, SMTP_URL points to Mailpit, which catches every email
// and shows it at http://localhost:8025 instead of delivering it. Use
// 127.0.0.1 rather than localhost there: Docker only listens on IPv4, and
// connections tried over IPv6 hang.
const transport = smtpUrl
  ? nodemailer.createTransport(withTimeouts(smtpUrl))
  : null;

/** Fails with an error in the logs instead of waiting forever. */
function withTimeouts(url: string) {
  const parsed = new URL(url);
  for (const [name, ms] of [
    ["connectionTimeout", "10000"],
    ["greetingTimeout", "10000"],
    ["socketTimeout", "20000"],
  ]) {
    if (!parsed.searchParams.has(name)) parsed.searchParams.set(name, ms);
  }
  return parsed.toString();
}

type Email = { to: string; subject: string; text: string; html: string };

export async function sendEmail(email: Email) {
  if (!transport) {
    throw new Error("SMTP_URL is not set, so emails cannot be sent.");
  }
  await transport.sendMail({ from, ...email });
}

/** The email with the code that lets someone sign in or create an account. */
export function signInCodeEmail(to: string, code: string): Email {
  const minutes = 10;
  return {
    to,
    subject: `${code} est votre code de connexion à Demos`,
    text: [
      "Bonjour,",
      "",
      `Voici votre code de connexion à Demos : ${code}`,
      "",
      `Il est valable ${minutes} minutes. Si vous n’avez pas demandé ce code, ignorez simplement ce message : personne ne pourra se connecter sans lui.`,
      "",
      "L’équipe Demos",
    ].join("\n"),
    html: `<!doctype html>
<html lang="fr">
  <body style="font-family: system-ui, sans-serif; line-height: 1.5">
    <p>Bonjour,</p>
    <p>Voici votre code de connexion à Demos :</p>
    <p style="font-size: 2em; font-weight: bold; letter-spacing: 0.2em">${code}</p>
    <p>Il est valable ${minutes} minutes. Si vous n’avez pas demandé ce code, ignorez simplement ce message : personne ne pourra se connecter sans lui.</p>
    <p>L’équipe Demos</p>
  </body>
</html>`,
  };
}
