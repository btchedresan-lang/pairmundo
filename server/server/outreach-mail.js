// The outreach agent's mailbox and the look of its emails.
//
// The agent sends and reads from its own Google Workspace mailbox on a separate domain (for example
// badji@getpairmundo.com), so cold outreach can never hurt pairmundo.com, which carries account emails. It signs in
// with an app password: SMTP (smtp.gmail.com:465) to send, IMAP (imap.gmail.com:993) to read replies. Sent emails
// land in the mailbox's Sent folder like any email Badji writes, so the mailbox stays the full record.
//
// Every email is a personal letter in Georgia: the words, one picture embedded under them (a one-pager, a guide),
// Badji's branded signature, and a small grey line saying why they got it, with a working unsubscribe link.

const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SERIF = "Georgia, 'Times New Roman', Times, serif";
const INK = '#2b2a33';
const BLUE = '#3b5bdb';
const MUTED = '#8a8f9e';

/** Pictures an email can carry, each opening its full version. The agent picks one that supports the email's point. */
export const MEDIA = {
  'pricing-for-agencies.jpg': { alt: 'PairMundo pricing for agencies, by type of agency', link: '/media/PairMundo-pricing-for-agencies.pdf', caption: 'Open the pricing one-pager (PDF)' },
  'closed-loop-for-agencies.jpg': { alt: 'The Closed Loop: a closed PairMundo space for your agency', link: '/media/PairMundo-Closed-Loop-for-agencies.pdf', caption: 'Open the Closed Loop one-pager (PDF)' },
  'we-upload-your-au-pairs.jpg': { alt: "We'll put your au pairs on PairMundo for you: how it works", link: '/media/PairMundo-we-upload-your-au-pairs.pdf', caption: 'Open the one-pager (PDF)' },
  'agency-profile-guide.jpg': { alt: 'PairMundo profile guide for agencies', link: '/media/PairMundo-profile-guide-for-agencies.pdf', caption: 'Open the full guide (PDF)' },
  'swipe-match-chat.jpg': { alt: 'Swipe, match and chat in the PairMundo app', link: '/', caption: 'See the app at pairmundo.com' },
  'sweden-families-want-european-aupairs.jpg': { alt: 'Host families in Sweden are looking for European au pairs', link: '/', caption: 'pairmundo.com' },
};
export const MEDIA_NAMES = Object.keys(MEDIA);

/** The small grey lines under every email, in the recipient's language where we have it. */
const FOOTER = {
  en: { why: 'You are receiving this because {org} lists this address for business enquiries.', stop: 'Unsubscribe', all: 'one click, and we will not email you again' },
  es: { why: 'Recibes este correo porque {org} publica esta dirección para consultas profesionales.', stop: 'Darse de baja', all: 'un clic y no volveremos a escribirte' },
  fr: { why: 'Vous recevez cet e-mail car {org} publie cette adresse pour les demandes professionnelles.', stop: 'Se désabonner', all: 'un clic et nous ne vous écrirons plus' },
  de: { why: 'Sie erhalten diese E-Mail, weil {org} diese Adresse für geschäftliche Anfragen angibt.', stop: 'Abmelden', all: 'ein Klick, und wir schreiben Ihnen nicht mehr' },
  pt: { why: 'Você recebe este e-mail porque {org} divulga este endereço para contatos profissionais.', stop: 'Cancelar inscrição', all: 'um clique e não voltaremos a escrever' },
  it: { why: 'Ricevi questa e-mail perché {org} indica questo indirizzo per richieste professionali.', stop: 'Annulla iscrizione', all: 'un clic e non ti scriveremo più' },
  sv: { why: 'Du får det här mejlet eftersom {org} anger adressen för affärsförfrågningar.', stop: 'Avregistrera', all: 'ett klick, så mejlar vi inte igen' },
  nl: { why: 'U ontvangt deze e-mail omdat {org} dit adres vermeldt voor zakelijke vragen.', stop: 'Afmelden', all: 'één klik en we mailen u niet meer' },
};
// Partners already working with PairMundo get a softer line: they're in touch because they're partners.
const PARTNER_WHY = { en: 'You are receiving this as a PairMundo partner agency.', es: 'Recibes este correo como agencia asociada de PairMundo.',
  fr: 'Vous recevez cet e-mail en tant qu\'agence partenaire de PairMundo.', de: 'Sie erhalten diese E-Mail als Partneragentur von PairMundo.',
  pt: 'Você recebe este e-mail como agência parceira da PairMundo.', it: 'Ricevi questa e-mail come agenzia partner di PairMundo.', sv: 'Du får det här mejlet som partnerbyrå till PairMundo.',
  nl: 'U ontvangt deze e-mail als partnerbureau van PairMundo.' };

/**
 * Builds the email: { subject, text, html, headers }.
 * body is the letter as plain text, ending with the sign-off ("Warm regards,\nBadji"). base is pairmundo.com, where
 * pictures and the unsubscribe page live. image is a name from MEDIA, or { src, alt, link, caption }.
 */
export function letter({ subject, body, image, base, lang = 'en', org, unsubscribeUrl, mailbox, partner = false, postal = process.env.OUTREACH_POSTAL_ADDRESS }) {
  const root = String(base || 'https://pairmundo.com').replace(/\/$/, '');
  const abs = (u) => (/^https?:/.test(u) ? u : `${root}${u.startsWith('/') ? '' : '/'}${u}`);
  const f = FOOTER[lang] || FOOTER.en;
  const why = partner ? (PARTNER_WHY[lang] || PARTNER_WHY.en) : f.why.replace('{org}', org || 'your organisation');
  const pic = typeof image === 'string' ? (MEDIA[image] ? { src: `/media/email/${image}`, ...MEDIA[image] } : null) : image || null;
  const paras = String(body).trim().split(/\n{2,}/);
  // The sign-off (closing words and "Badji") sits right above the signature.
  const signoff = paras.length > 1 && /badji\s*$/i.test(paras[paras.length - 1]) ? paras.pop().split('\n').filter((l) => !/^\s*badji\s*$/i.test(l)) : [];
  const linkify = (x) => esc(x).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:${BLUE}">${u}</a>`);
  const p = (t) => `<p style="margin:0 0 16px;font-family:${SERIF};font-size:16px;line-height:1.55;color:${INK}">${linkify(t).replace(/\n/g, '<br>')}</p>`;
  const picture = pic ? `<p style="margin:6px 0 8px"><a href="${esc(abs(pic.link || '/'))}"><img src="${esc(abs(pic.src))}" width="520" alt="${esc(pic.alt)}"
      style="display:block;width:100%;max-width:520px;height:auto;border:1px solid #e3e6f0;border-radius:10px"></a></p>
    ${pic.caption ? `<p style="margin:0 0 18px;font-family:${SERIF};font-size:14px;line-height:1.4"><a href="${esc(abs(pic.link || '/'))}" style="color:${BLUE}">${esc(pic.caption)}</a></p>` : ''}` : '';
  const signature = `${signoff.length ? p(signoff.join('\n')) : ''}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;font-family:${SERIF};font-size:14px;line-height:1.45;color:#2d3557"><tr>
  <td valign="top" style="padding-right:12px"><img src="${root}/media/email/icon.png" width="48" height="48" alt="PairMundo" style="display:block;border:0;border-radius:12px"></td>
  <td valign="top" style="border-left:3px solid #f3c94f;padding-left:12px"><div style="font-size:17px;font-weight:bold;color:#1f2a5c">Badji</div>
    <div>Co-founder &amp; Partnerships, <b style="color:${BLUE}">PairMundo</b></div>
    <div style="margin-top:2px">🌍 <a href="https://pairmundo.com" style="color:${BLUE};text-decoration:none;font-weight:bold">pairmundo.com</a>${mailbox ? ` · <a href="mailto:${esc(mailbox)}" style="color:${BLUE};text-decoration:none">${esc(mailbox)}</a>` : ''}</div></td></tr>
  <tr><td colspan="2" style="padding-top:10px"><a href="https://pairmundo.com"><img src="${root}/media/email/signature-banner.png" width="400" alt="The PairMundo app: swipe, match, welcome your au pair" style="display:block;width:100%;max-width:400px;height:auto;border:0;border-radius:12px"></a></td></tr></table>`;
  // As small as mail apps still show legibly, in muted grey: legally it has to stay readable and the link has to work.
  const small = `font-family:${SERIF};font-size:10px;line-height:1.35;color:${MUTED}`;
  // Emails about a call someone booked themselves carry no unsubscribe line when there is no conversation to stop.
  const footer = unsubscribeUrl ? `<p style="margin:0;${small}">${esc(why)} <a href="${esc(unsubscribeUrl)}" style="color:${MUTED};text-decoration:underline">${esc(f.stop)}</a> (${esc(f.all)}).${postal ? `<br>PairMundo · ${esc(postal)}` : ''}</p>` : '';
  const html = `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#ffffff"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:20px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px"><tr><td>
${paras.map(p).join('')}${picture}${signature}${footer}
</td></tr></table></td></tr></table></body></html>`;
  const text = [paras.join('\n\n'), pic?.caption ? `${pic.caption}: ${abs(pic.link || '/')}` : null,
    [...signoff, 'Badji', 'Co-founder & Partnerships, PairMundo', `pairmundo.com${mailbox ? ` · ${mailbox}` : ''}`].join('\n'),
    unsubscribeUrl ? `--\n${why} ${f.stop}: ${unsubscribeUrl}${postal ? `\nPairMundo · ${postal}` : ''}` : null].filter(Boolean).join('\n\n');
  const headers = unsubscribeUrl ? { 'List-Unsubscribe': `<${unsubscribeUrl}>${mailbox ? `, <mailto:${mailbox}?subject=unsubscribe>` : ''}`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {};
  return { subject, text, html, headers };
}

/**
 * The real mailbox, or null when OUTREACH_EMAIL and OUTREACH_APP_PASSWORD aren't set (the agent then only drafts).
 * send() returns the Message-ID it used, so replies can be matched to the thread; fetchNew(afterUid) returns new
 * inbox messages, oldest first.
 */
export function createGmailMailbox({ email = process.env.OUTREACH_EMAIL, password = process.env.OUTREACH_APP_PASSWORD,
  smtpHost = process.env.OUTREACH_SMTP_HOST || 'smtp.gmail.com', imapHost = process.env.OUTREACH_IMAP_HOST || 'imap.gmail.com' } = {}) {
  if (!email || !password) return null;
  const pass = String(password).replace(/\s+/g, '');
  const domain = email.split('@')[1];
  let transport;
  const smtp = async () => {
    if (!transport) {
      const { default: nodemailer } = await import('nodemailer');
      transport = nodemailer.createTransport({ host: smtpHost, port: 465, secure: true, auth: { user: email, pass } });
    }
    return transport;
  };
  const imap = async (fn) => {
    const { ImapFlow } = await import('imapflow');
    const client = new ImapFlow({ host: imapHost, port: 993, secure: true, auth: { user: email, pass }, logger: false });
    await client.connect();
    try { return await fn(client); } finally { await client.logout().catch(() => {}); }
  };
  return {
    address: email,
    // icalEvent ({ method, filename, content }) makes the email a calendar invite that mail apps offer to add.
    async send({ to, subject, text, html, headers = {}, inReplyTo = null, references = [], fromName = 'Badji from PairMundo', icalEvent = null }) {
      const messageId = `<${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 10)}@${domain}>`;
      await (await smtp()).sendMail({ from: { name: fromName, address: email }, to, subject, text, html, messageId, headers, ...(icalEvent ? { icalEvent } : {}),
        ...(inReplyTo ? { inReplyTo, references: [...references, inReplyTo].filter((v, i, a) => v && a.indexOf(v) === i).join(' ') } : {}) });
      return { messageId };
    },
    async fetchNew(afterUid = 0) {
      const { simpleParser } = await import('mailparser');
      return imap(async (client) => {
        const lock = await client.getMailboxLock('INBOX');
        const out = [];
        try {
          for await (const m of client.fetch(`${Number(afterUid) + 1}:*`, { uid: true, source: true }, { uid: true })) {
            if (m.uid <= afterUid) continue; // "n:*" always returns the last message, even an old one
            const p = await simpleParser(m.source);
            const h = (k) => p.headers.get(k);
            out.push({ uid: m.uid, messageId: p.messageId || null, from: p.from?.value?.[0]?.address?.toLowerCase() || '', fromName: p.from?.value?.[0]?.name || '',
              subject: p.subject || '', text: (p.text || '').slice(0, 20000), date: p.date?.toISOString() || null,
              inReplyTo: p.inReplyTo || null, references: [].concat(p.references || []),
              auto: String(h('auto-submitted') || 'no').toLowerCase() !== 'no' || !!h('x-autoreply') || !!h('x-autorespond') || /^(auto_reply|bulk|junk)$/i.test(String(h('precedence') || '')),
              failedRecipients: String(h('x-failed-recipients') || '').toLowerCase() });
          }
        } finally { lock.release(); }
        return out;
      });
    },
    async verify() {
      await (await smtp()).verify();
      await imap(async (client) => { await client.mailboxOpen('INBOX'); });
      return true;
    },
  };
}
