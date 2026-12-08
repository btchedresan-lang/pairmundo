// Text the server sends people outside the app screens: notifications (in-app and push) and account emails.
// Each person gets them in the language their app uses (saved from the Accept-Language header), else English.
// The app's own screens are translated in mobile/src/locales.

import { readFileSync } from 'node:fs';

export const LANGS = ['en', 'es', 'fr', 'de', 'pt', 'sv'];

/** The first supported language in an Accept-Language header such as "es-MX,es;q=0.9,en;q=0.8". */
export function pickLang(header) {
  for (const part of String(header || '').split(',')) {
    const code = part.trim().split(/[-_;]/)[0].toLowerCase();
    if (LANGS.includes(code)) return code;
  }
  return null;
}

export const DICT = {
  "Thanks for your interest in {app}!\n\nThe {live} app is out now: {store}\n\nWe'll email you the day the {soon} app is ready. You can also sign up and start matching on the website today. This link opens the sign-up page with your email filled in: {signup}\n\nTo leave the list, open this link: {link}": {
    es: "¡Gracias por tu interés en {app}!\n\nLa app para {live} ya está disponible: {store}\n\nTe escribiremos el día que la app para {soon} esté lista. También puedes registrarte y empezar a hacer match en la web hoy mismo. Este enlace abre la página de registro con tu email ya escrito: {signup}\n\nPara salir de la lista, abre este enlace: {link}",
    fr: "Merci de votre intérêt pour {app} !\n\nL'application {live} est disponible : {store}\n\nNous vous écrirons le jour où l'application {soon} sera prête. Vous pouvez aussi vous inscrire et commencer à matcher sur le site dès aujourd'hui. Ce lien ouvre la page d'inscription avec votre adresse e-mail déjà remplie : {signup}\n\nPour quitter la liste, ouvrez ce lien : {link}",
    de: "Danke für dein Interesse an {app}!\n\nDie {live}-App ist jetzt da: {store}\n\nWir schreiben dir an dem Tag, an dem die {soon}-App fertig ist. Du kannst dich auch heute schon auf der Website anmelden und matchen. Dieser Link öffnet die Registrierung mit deiner E-Mail-Adresse schon eingetragen: {signup}\n\nUm die Liste zu verlassen, öffne diesen Link: {link}",
    pt: "Obrigado pelo seu interesse no {app}!\n\nO app para {live} já está disponível: {store}\n\nVamos te avisar por e-mail no dia em que o app para {soon} estiver pronto. Você também pode se cadastrar e começar a dar match no site hoje mesmo. Este link abre a página de cadastro com seu e-mail já preenchido: {signup}\n\nPara sair da lista, abra este link: {link}" },
  'Your placement is confirmed. Next: read and sign the au pair agreement together.': {
    es: 'Tu estancia está confirmada. Siguiente paso: leed y firmad juntos el acuerdo de au pair.', fr: 'Votre placement est confirmé. Prochaine étape : lisez et signez ensemble le contrat au pair.',
    de: 'Eure Vermittlung ist bestätigt. Nächster Schritt: Lest und unterschreibt gemeinsam den Au-pair-Vertrag.', pt: 'Sua estadia está confirmada. Próximo passo: leiam e assinem juntos o acordo de au pair.' },
  'Your au pair agreement is signed by both of you. Next: work through your checklist.': {
    es: 'Ambos habéis firmado el acuerdo de au pair. Siguiente paso: completa tu lista.', fr: 'Vous avez tous deux signé le contrat au pair. Prochaine étape : avancez dans votre liste.',
    de: 'Ihr habt beide den Au-pair-Vertrag unterschrieben. Nächster Schritt: Arbeite deine Checkliste ab.', pt: 'Vocês dois assinaram o acordo de au pair. Próximo passo: complete sua lista.' },
  "It's a match! {name} liked you back.": {
    es: '¡Es un match! A {name} también le gustas.', fr: "C'est un match ! {name} vous a aussi liké.",
    de: 'Es ist ein Match! {name} mag dich auch.', pt: 'Deu match! {name} também curtiu você.' },
  '{name} super liked you! ⭐': {
    es: '¡{name} te dio un súper like! ⭐', fr: '{name} vous a envoyé un super like ! ⭐',
    de: '{name} hat dir ein Super Like gegeben! ⭐', pt: '{name} te deu um super like! ⭐' },
  'Someone new liked you. See who in Likes.': {
    es: 'Le gustas a alguien nuevo. Descubre quién en Likes.', fr: "Quelqu'un de nouveau vous a liké. Découvrez qui dans Likes.",
    de: 'Jemand Neues mag dich. Sieh unter Likes nach, wer.', pt: 'Alguém novo curtiu você. Veja quem em Curtidas.' },
  'A new au pair just joined PairMundo. Take a look!': {
    es: 'Un nuevo au pair acaba de unirse a PairMundo. ¡Échale un vistazo!', fr: 'Un nouvel au pair vient de rejoindre PairMundo. Jetez un œil !',
    de: 'Ein neues Au-pair ist gerade PairMundo beigetreten. Schau es dir an!', pt: 'Um novo au pair acabou de entrar no PairMundo. Dê uma olhada!' },
  '{n} new au pairs joined PairMundo. Take a look!': {
    es: '{n} nuevos au pairs se han unido a PairMundo. ¡Échales un vistazo!', fr: '{n} nouveaux au pairs ont rejoint PairMundo. Jetez un œil !',
    de: '{n} neue Au-pairs sind PairMundo beigetreten. Schau sie dir an!', pt: '{n} novos au pairs entraram no PairMundo. Dê uma olhada!' },
  'A new host family just joined PairMundo. Take a look!': {
    es: 'Una nueva familia anfitriona acaba de unirse a PairMundo. ¡Échale un vistazo!', fr: "Une nouvelle famille d'accueil vient de rejoindre PairMundo. Jetez un œil !",
    de: 'Eine neue Gastfamilie ist gerade PairMundo beigetreten. Schau sie dir an!', pt: 'Uma nova família anfitriã acabou de entrar no PairMundo. Dê uma olhada!' },
  '{n} new host families joined PairMundo. Take a look!': {
    es: '{n} nuevas familias anfitrionas se han unido a PairMundo. ¡Échales un vistazo!', fr: "{n} nouvelles familles d'accueil ont rejoint PairMundo. Jetez un œil !",
    de: '{n} neue Gastfamilien sind PairMundo beigetreten. Schau sie dir an!', pt: '{n} novas famílias anfitriãs entraram no PairMundo. Dê uma olhada!' },
  '{name} is interested in matching with you.': {
    es: '{name} quiere hacer match contigo.', fr: '{name} aimerait matcher avec vous.',
    de: '{name} möchte mit dir matchen.', pt: '{name} quer dar match com você.' },
  '{name} proposed a placement. Review and confirm it.': {
    es: '{name} ha propuesto una estancia. Revísala y confírmala.', fr: '{name} a proposé un placement. Vérifiez-le et confirmez-le.',
    de: '{name} hat eine Vermittlung vorgeschlagen. Prüfe und bestätige sie.', pt: '{name} propôs uma estadia. Revise e confirme.' },
  'Your placement is confirmed. Work through the checklist together.': {
    es: 'Tu estancia está confirmada. Completad juntos la lista de tareas.', fr: 'Votre placement est confirmé. Suivez la liste de tâches ensemble.',
    de: 'Eure Vermittlung ist bestätigt. Arbeitet die Checkliste gemeinsam ab.', pt: 'Sua estadia está confirmada. Façam a lista de tarefas juntos.' },
  'Your placement is now active.': {
    es: 'Tu estancia ya está activa.', fr: 'Votre placement est maintenant en cours.', de: 'Eure Vermittlung ist jetzt aktiv.', pt: 'Sua estadia agora está ativa.' },
  'Your placement is now completed.': {
    es: 'Tu estancia ha finalizado.', fr: 'Votre placement est maintenant terminé.', de: 'Eure Vermittlung ist jetzt abgeschlossen.', pt: 'Sua estadia foi concluída.' },
  'Your placement was cancelled.': {
    es: 'Tu estancia se ha cancelado.', fr: 'Votre placement a été annulé.', de: 'Eure Vermittlung wurde storniert.', pt: 'Sua estadia foi cancelada.' },
  'Your placement ended. Leave a review to help the community.': {
    es: 'Tu estancia ha terminado. Deja una reseña para ayudar a la comunidad.', fr: 'Votre placement est terminé. Laissez un avis pour aider la communauté.',
    de: 'Eure Vermittlung ist beendet. Hinterlasse eine Bewertung, um der Community zu helfen.', pt: 'Sua estadia terminou. Deixe uma avaliação para ajudar a comunidade.' },
  '{name} left you a review. It appears once you review them too, or {days} days after the placement ends.': {
    es: '{name} te ha dejado una reseña. Se mostrará cuando tú también le valores, o {days} días después de que termine la estancia.',
    fr: "{name} vous a laissé un avis. Il s'affichera quand vous l'aurez évalué à votre tour, ou {days} jours après la fin du placement.",
    de: '{name} hat dich bewertet. Die Bewertung erscheint, sobald du auch bewertest, oder {days} Tage nach Ende der Vermittlung.',
    pt: '{name} deixou uma avaliação para você. Ela aparece quando você também avaliar, ou {days} dias após o fim da estadia.' },
  'Your profile has a new verification badge.': {
    es: 'Tu perfil tiene una nueva insignia de verificación.', fr: 'Votre profil a un nouveau badge de vérification.',
    de: 'Dein Profil hat ein neues Verifizierungsabzeichen.', pt: 'Seu perfil ganhou um novo selo de verificação.' },
  "{aupair} asked you to review them on {app}": {
    es: "{aupair} te pidió una reseña en {app}", fr: "{aupair} vous demande un avis sur {app}", de: "{aupair} bittet dich auf {app} um eine Bewertung", pt: "{aupair} pediu sua avaliação no {app}" },
  "Hello,\n\n{aupair} is looking for a new host family on {app}, an app where au pairs and host families find each other, and asked you to review the time they looked after your children.\n\nIt takes about two minutes. Open this link, make your free {app} account with this email address, and answer five short questions:\n{link}\n\nThe account shows families the review really comes from you. They will see your answers and your first name, never your email.\n\nIf you don't know {aupair}, you can ignore this email or say so on the page.": {
    es: "Hola:\n\n{aupair} busca una nueva familia de acogida en {app}, una app donde au pairs y familias de acogida se encuentran, y te pide una reseña del tiempo en que cuidó a tus hijos.\n\nSon unos dos minutos. Abre este enlace, crea tu cuenta gratuita de {app} con esta dirección de email y responde cinco preguntas cortas:\n{link}\n\nLa cuenta muestra a las familias que la reseña viene realmente de ti. Verán tus respuestas y tu nombre de pila, nunca tu email.\n\nSi no conoces a {aupair}, puedes ignorar este email o indicarlo en la página.", fr: "Bonjour,\n\n{aupair} cherche une nouvelle famille d'accueil sur {app}, une application où au pairs et familles d'accueil se trouvent, et vous demande un avis sur la période où {aupair} a gardé vos enfants.\n\nCela prend environ deux minutes. Ouvrez ce lien, créez votre compte {app} gratuit avec cette adresse email et répondez à cinq courtes questions :\n{link}\n\nLe compte montre aux familles que l'avis vient vraiment de vous. Elles verront vos réponses et votre prénom, jamais votre email.\n\nSi vous ne connaissez pas {aupair}, vous pouvez ignorer cet email ou le signaler sur la page.", de: "Hallo,\n\n{aupair} sucht auf {app}, einer App, in der Au-pairs und Gastfamilien zueinanderfinden, eine neue Gastfamilie und bittet dich, die Zeit zu bewerten, in der {aupair} deine Kinder betreut hat.\n\nDas dauert etwa zwei Minuten. Öffne diesen Link, lege mit dieser E-Mail-Adresse dein kostenloses {app}-Konto an und beantworte fünf kurze Fragen:\n{link}\n\nDas Konto zeigt Familien, dass die Bewertung wirklich von dir kommt. Sie sehen deine Antworten und deinen Vornamen, nie deine E-Mail.\n\nWenn du {aupair} nicht kennst, kannst du diese E-Mail ignorieren oder es auf der Seite angeben.", pt: "Olá!\n\n{aupair} está procurando uma nova família anfitriã no {app}, um app onde au pairs e famílias anfitriãs se encontram, e pediu que você avalie o tempo em que cuidou das suas crianças.\n\nLeva uns dois minutos. Abra este link, crie sua conta gratuita no {app} com este endereço de email e responda cinco perguntas curtas:\n{link}\n\nA conta mostra às famílias que a avaliação vem mesmo de você. Elas verão suas respostas e seu primeiro nome, nunca seu email.\n\nSe você não conhece {aupair}, pode ignorar este email ou dizer isso na página." },
  "{name} confirmed your reference. Families can now see it on your profile.": {
    es: "{name} confirmó tu referencia. Las familias ya pueden verla en tu perfil.", fr: "{name} a confirmé ta référence. Les familles peuvent maintenant la voir sur ton profil.", de: "{name} hat deine Referenz bestätigt. Familien sehen sie jetzt auf deinem Profil.", pt: "{name} confirmou sua referência. As famílias já podem vê-la no seu perfil." },
  "You're on the {app} list": {
    es: 'Estás en la lista de {app}', fr: 'Vous êtes sur la liste {app}', de: 'Du stehst auf der {app}-Liste', pt: 'Você está na lista do {app}' },
  "Thanks for your interest in {app}!\n\nWe'll email you when the iPhone and Android apps are ready. Until then you can already sign up and start matching on the website. This link opens the sign-up page with your email filled in: {signup}\n\nTo leave the list, open this link: {link}": {
    es: "¡Gracias por tu interés en {app}!\n\nTe escribiremos cuando las apps para iPhone y Android estén listas. Mientras tanto, ya puedes registrarte y empezar a hacer match en la web. Este enlace abre la página de registro con tu email ya escrito: {signup}\n\nPara salir de la lista, abre este enlace: {link}",
    fr: "Merci de votre intérêt pour {app} !\n\nNous vous écrirons quand les applications iPhone et Android seront prêtes. En attendant, vous pouvez déjà vous inscrire et commencer à matcher sur le site. Ce lien ouvre la page d'inscription avec votre adresse e-mail déjà remplie : {signup}\n\nPour quitter la liste, ouvrez ce lien : {link}",
    de: "Danke für dein Interesse an {app}!\n\nWir schreiben dir, sobald die Apps für iPhone und Android fertig sind. Bis dahin kannst du dich schon auf der Website anmelden und matchen. Dieser Link öffnet die Registrierung mit deiner E-Mail-Adresse schon eingetragen: {signup}\n\nUm die Liste zu verlassen, öffne diesen Link: {link}",
    pt: "Obrigado pelo seu interesse no {app}!\n\nVamos te avisar por e-mail quando os apps para iPhone e Android estiverem prontos. Enquanto isso, você já pode se cadastrar e começar a dar match no site. Este link abre a página de cadastro com seu e-mail já preenchido: {signup}\n\nPara sair da lista, abra este link: {link}" },
  "You're off the list. We won't email you about the launch.": {
    es: 'Ya no estás en la lista. No te escribiremos sobre el lanzamiento.', fr: "Vous ne faites plus partie de la liste. Nous ne vous écrirons pas au sujet du lancement.",
    de: 'Du bist nicht mehr auf der Liste. Wir schreiben dir nicht zum Start.', pt: 'Você saiu da lista. Não vamos mandar e-mails sobre o lançamento.' },
  'This link was already used, or the address is not on the list.': {
    es: 'Este enlace ya se usó o la dirección no está en la lista.', fr: "Ce lien a déjà été utilisé, ou l'adresse ne figure pas sur la liste.",
    de: 'Dieser Link wurde schon benutzt, oder die Adresse steht nicht auf der Liste.', pt: 'Este link já foi usado ou o endereço não está na lista.' },
  'Your {app} code: {code}': {
    es: 'Tu código de {app}: {code}', fr: 'Votre code {app} : {code}', de: 'Dein {app}-Code: {code}', pt: 'Seu código do {app}: {code}' },
  "Welcome to {app}!\n\nYour confirmation code is {code}. Enter it in the app to confirm your email. It expires in 30 minutes.\n\nIf you didn't sign up, you can ignore this email.": {
    es: '¡Bienvenido/a a {app}!\n\nTu código de confirmación es {code}. Introdúcelo en la app para confirmar tu correo. Caduca en 30 minutos.\n\nSi no te has registrado, puedes ignorar este correo.',
    fr: "Bienvenue sur {app} !\n\nVotre code de confirmation est {code}. Saisissez-le dans l'app pour confirmer votre e-mail. Il expire dans 30 minutes.\n\nSi vous ne vous êtes pas inscrit, ignorez cet e-mail.",
    de: 'Willkommen bei {app}!\n\nDein Bestätigungscode ist {code}. Gib ihn in der App ein, um deine E-Mail-Adresse zu bestätigen. Er läuft in 30 Minuten ab.\n\nWenn du dich nicht registriert hast, kannst du diese E-Mail ignorieren.',
    pt: 'Boas-vindas ao {app}!\n\nSeu código de confirmação é {code}. Digite-o no app para confirmar seu e-mail. Ele expira em 30 minutos.\n\nSe você não se cadastrou, pode ignorar este e-mail.' },
  'Reset your {app} password': {
    es: 'Restablece tu contraseña de {app}', fr: 'Réinitialisez votre mot de passe {app}', de: 'Setze dein {app}-Passwort zurück', pt: 'Redefina sua senha do {app}' },
  "Your password reset code is {code}. Enter it in the app with your new password. It expires in 30 minutes.\n\nIf you didn't ask to reset your password, you can ignore this email; your password stays the same.": {
    es: 'Tu código para restablecer la contraseña es {code}. Introdúcelo en la app junto con tu nueva contraseña. Caduca en 30 minutos.\n\nSi no has pedido restablecer tu contraseña, ignora este correo; tu contraseña no cambiará.',
    fr: "Votre code de réinitialisation est {code}. Saisissez-le dans l'app avec votre nouveau mot de passe. Il expire dans 30 minutes.\n\nSi vous n'avez pas demandé à réinitialiser votre mot de passe, ignorez cet e-mail ; votre mot de passe reste inchangé.",
    de: 'Dein Code zum Zurücksetzen des Passworts ist {code}. Gib ihn in der App zusammen mit deinem neuen Passwort ein. Er läuft in 30 Minuten ab.\n\nWenn du das nicht angefordert hast, kannst du diese E-Mail ignorieren; dein Passwort bleibt unverändert.',
    pt: 'Seu código para redefinir a senha é {code}. Digite-o no app com sua nova senha. Ele expira em 30 minutos.\n\nSe você não pediu para redefinir a senha, pode ignorar este e-mail; sua senha continua a mesma.' },

  'Your ID is verified. Your profile now shows the ID verified badge.': {
    es: 'Tu identidad está verificada. Tu perfil ya muestra la insignia de ID verificado.', fr: "Votre identité est vérifiée. Votre profil affiche maintenant le badge Identité vérifiée.",
    de: 'Deine Identität ist bestätigt. Dein Profil zeigt jetzt das Abzeichen „Identität verifiziert“.', pt: 'Sua identidade foi verificada. Seu perfil agora mostra o selo de identidade verificada.' },
  'Your Rematch Guarantee gave you {days} free days of the Family Pass to find your next au pair.': {
    es: 'Tu Garantía de Rematch te ha dado {days} días gratis del Family Pass para encontrar a tu próximo au pair.', fr: 'Votre Garantie Rematch vous offre {days} jours gratuits du Family Pass pour trouver votre prochain au pair.',
    de: 'Deine Rematch-Garantie schenkt dir {days} kostenlose Tage Family Pass, um dein nächstes Au-pair zu finden.', pt: 'Sua Garantia de Rematch deu a você {days} dias grátis do Family Pass para encontrar seu próximo au pair.' },
  'Contact details are now unlocked for your placement. You can share phone numbers and emails in your chat.': {
    es: 'Los datos de contacto ya están desbloqueados para tu colocación. Ya podéis compartir teléfonos y emails en el chat.', fr: 'Les coordonnées sont maintenant débloquées pour votre placement. Vous pouvez partager téléphones et e-mails dans le chat.',
    de: 'Kontaktdaten sind für eure Vermittlung jetzt freigeschaltet. Ihr könnt im Chat Telefonnummern und E-Mails teilen.', pt: 'Os contatos agora estão liberados para a sua colocação. Vocês podem compartilhar telefones e e-mails no chat.',
    sv: 'Kontaktuppgifter är nu upplåsta för er placering. Ni kan dela telefonnummer och mejl i chatten.' },
  "Your placement is confirmed. Contact details unlock as soon as the agency has finished its part, and we'll let you both know. Please send this again then.": {
    es: 'Vuestra colocación está confirmada. Los datos de contacto se desbloquean en cuanto la agencia termine su parte, y os avisaremos a los dos. Vuelve a enviarlo entonces.',
    fr: "Votre placement est confirmé. Les coordonnées se débloquent dès que l'agence a terminé sa part, et nous vous préviendrons tous les deux. Renvoyez ce message à ce moment-là.",
    de: 'Eure Vermittlung ist bestätigt. Kontaktdaten werden freigeschaltet, sobald die Agentur ihren Teil erledigt hat, und wir sagen euch beiden Bescheid. Schick es dann bitte noch einmal.',
    pt: 'A colocação está confirmada. Os contatos são liberados assim que a agência terminar a parte dela, e avisaremos vocês dois. Envie de novo nesse momento.',
    sv: 'Er placering är bekräftad. Kontaktuppgifter låses upp så snart byrån är klar med sin del, och vi meddelar er båda. Skicka det igen då.' },
  'Your Family Pass is active. You can now message au pairs and see who liked you.': {
    es: 'Tu Family Pass está activo. Ya puedes escribir a au pairs y ver a quién le gustas.', fr: 'Votre Family Pass est actif. Vous pouvez maintenant écrire aux au pairs et voir qui vous a liké.',
    de: 'Dein Family Pass ist aktiv. Du kannst jetzt Au-pairs schreiben und sehen, wer dich mag.', pt: 'Seu Family Pass está ativo. Agora você pode mandar mensagens para au pairs e ver quem curtiu você.' },
  'Your Family Pass ends in {days} days. Renew it to keep messaging au pairs.': {
    es: 'Tu Family Pass termina en {days} días. Renuévalo para seguir escribiendo a au pairs.', fr: 'Votre Family Pass se termine dans {days} jours. Renouvelez-le pour continuer à écrire aux au pairs.',
    de: 'Dein Family Pass endet in {days} Tagen. Verlängere ihn, um Au-pairs weiter schreiben zu können.', pt: 'Seu Family Pass termina em {days} dias. Renove para continuar mandando mensagens para au pairs.' },
  'Your Family Pass ends within 24 hours. Renew it to keep messaging au pairs.': {
    es: 'Tu Family Pass termina en menos de 24 horas. Renuévalo para seguir escribiendo a au pairs.', fr: 'Votre Family Pass se termine dans moins de 24 heures. Renouvelez-le pour continuer à écrire aux au pairs.',
    de: 'Dein Family Pass endet in weniger als 24 Stunden. Verlängere ihn, um Au-pairs weiter schreiben zu können.', pt: 'Seu Family Pass termina em menos de 24 horas. Renove para continuar mandando mensagens para au pairs.' },
  'Your Family Pass has ended. Get a new one to keep messaging au pairs and see who liked you.': {
    es: 'Tu Family Pass ha terminado. Consigue uno nuevo para seguir escribiendo a au pairs y ver a quién le gustas.', fr: "Votre Family Pass est terminé. Prenez-en un nouveau pour continuer à écrire aux au pairs et voir qui vous a liké.",
    de: 'Dein Family Pass ist abgelaufen. Hol dir einen neuen, um Au-pairs weiter zu schreiben und zu sehen, wer dich mag.', pt: 'Seu Family Pass terminou. Adquira um novo para continuar mandando mensagens para au pairs e ver quem curtiu você.' },
  'Your Family Pass has ended. You still have {free} free days saved for signing up early. Use them whenever you are ready.': {
    es: 'Tu Family Pass ha terminado. Todavía tienes {free} días gratis guardados por registrarte pronto. Úsalos cuando quieras.', fr: "Votre Family Pass est terminé. Il vous reste {free} jours gratuits mis de côté pour votre inscription anticipée. Utilisez-les quand vous voulez.",
    de: 'Dein Family Pass ist abgelaufen. Du hast noch {free} Gratistage, weil du dich früh angemeldet hast. Löse sie ein, wann du willst.', pt: 'Seu Family Pass terminou. Você ainda tem {free} dias grátis guardados por ter se cadastrado cedo. Use quando quiser.' },
  'Your Family Pass has ended. You still have {free} free days saved, a gift from {from}. Use them whenever you are ready.': {
    es: 'Tu Family Pass ha terminado. Todavía tienes {free} días gratis guardados, un regalo de {from}. Úsalos cuando quieras.', fr: 'Votre Family Pass est terminé. Il vous reste {free} jours gratuits mis de côté, un cadeau de {from}. Utilisez-les quand vous voulez.',
    de: 'Dein Family Pass ist abgelaufen. Du hast noch {free} Gratistage, ein Geschenk von {from}. Löse sie ein, wann du willst.', pt: 'Seu Family Pass terminou. Você ainda tem {free} dias grátis guardados, um presente de {from}. Use quando quiser.' },
  'Your family is one of the first to join, so you get {days} extra free days of the Family Pass on top of the free trial. Sign up with this email address and use them whenever it suits you.': {
    es: 'Tu familia es de las primeras en unirse, así que recibes {days} días gratis extra del Family Pass además de la prueba gratuita. Regístrate con este correo y úsalos cuando te venga bien.',
    fr: "Votre famille fait partie des premières inscrites : vous recevez {days} jours gratuits de Family Pass en plus de l'essai gratuit. Inscrivez-vous avec cette adresse e-mail et utilisez-les quand cela vous convient.",
    de: 'Deine Familie ist eine der ersten, deshalb bekommst du zusätzlich zur kostenlosen Testphase {days} Gratistage Family Pass. Melde dich mit dieser E-Mail-Adresse an und löse sie ein, wann es dir passt.',
    pt: 'Sua família está entre as primeiras a entrar, então você ganha {days} dias grátis extras de Family Pass além do teste grátis. Cadastre-se com este e-mail e use quando for melhor para você.' },
  'Renew it in the app, or on the website: {link}': {
    es: 'Renuévalo en la app o en la web: {link}', fr: "Renouvelez-le dans l'app ou sur le site : {link}",
    de: 'Verlängere ihn in der App oder auf der Website: {link}', pt: 'Renove no app ou no site: {link}' },
  "{name}'s stay with you ends on {date}. Finding your next au pair usually takes about 3 months, so now is a good time to start looking.": {
    es: 'La estancia de {name} con vosotros termina el {date}. Encontrar a vuestro próximo au pair suele llevar unos 3 meses, así que es un buen momento para empezar a buscar.',
    fr: "Le séjour de {name} chez vous se termine le {date}. Trouver votre prochain au pair prend en général environ 3 mois : c'est le bon moment pour commencer à chercher.",
    de: 'Der Aufenthalt von {name} bei euch endet am {date}. Die Suche nach dem nächsten Au-pair dauert meist etwa 3 Monate, also ist jetzt ein guter Zeitpunkt, damit anzufangen.',
    pt: 'A estadia de {name} com vocês termina em {date}. Encontrar o próximo au pair costuma levar cerca de 3 meses, então agora é um bom momento para começar a procurar.' },
  'If your au pair year ends in the next few months, now is a good time to start looking for your next au pair. It usually takes about 3 months.': {
    es: 'Si vuestro año de au pair termina en los próximos meses, es un buen momento para empezar a buscar a vuestro próximo au pair. Suele llevar unos 3 meses.',
    fr: "Si votre année au pair se termine dans les prochains mois, c'est le bon moment pour chercher votre prochain au pair. Cela prend en général environ 3 mois.",
    de: 'Wenn euer Au-pair-Jahr in den nächsten Monaten endet, ist jetzt ein guter Zeitpunkt, nach dem nächsten Au-pair zu suchen. Das dauert meist etwa 3 Monate.',
    pt: 'Se o ano de au pair de vocês termina nos próximos meses, agora é um bom momento para começar a procurar o próximo au pair. Costuma levar cerca de 3 meses.' },
  'Time to find your next au pair': {
    es: 'Es hora de buscar a vuestro próximo au pair', fr: 'Il est temps de trouver votre prochain au pair', de: 'Zeit, euer nächstes Au-pair zu finden', pt: 'Hora de encontrar o próximo au pair' },
  'Start looking in the app, or on the website: {link}': {
    es: 'Empieza a buscar en la app o en la web: {link}', fr: "Commencez à chercher dans l'app ou sur le site : {link}",
    de: 'Fang in der App oder auf der Website an zu suchen: {link}', pt: 'Comece a procurar no app ou no site: {link}' },
  // Match reasons and warnings (matching.js)
  'Wants to go to {country}': { es: 'Quiere ir a {country}', fr: 'Destination souhaitée : {country}', de: 'Möchte nach {country}', pt: 'Quer ir para {country}' },
  "Destination is not in the au pair's preferred countries": {
    es: 'El destino no está entre los países preferidos del au pair', fr: "La destination ne fait pas partie des pays souhaités par l'au pair",
    de: 'Das Ziel gehört nicht zu den Wunschländern des Au-pairs', pt: 'O destino não está entre os países preferidos do au pair' },
  'Speaks {languages}': { es: 'Habla {languages}', fr: 'Parle {languages}', de: 'Spricht {languages}', pt: 'Fala {languages}' },
  'Missing required language: {languages}': {
    es: 'Falta un idioma requerido: {languages}', fr: 'Langue requise manquante : {languages}', de: 'Fehlende Pflichtsprache: {languages}', pt: 'Falta um idioma exigido: {languages}' },
  'Shares a home language': { es: 'Comparte un idioma de casa', fr: 'Parle une langue de la famille', de: 'Spricht eine Familiensprache', pt: 'Fala um idioma da família' },
  'Availability lines up with start date': {
    es: 'Su disponibilidad coincide con la fecha de inicio', fr: 'La disponibilité correspond à la date de début', de: 'Verfügbarkeit passt zum Startdatum', pt: 'A disponibilidade coincide com a data de início' },
  'Availability is far from the start date': {
    es: 'Su disponibilidad está lejos de la fecha de inicio', fr: 'La disponibilité est éloignée de la date de début', de: 'Verfügbarkeit liegt weit vom Startdatum entfernt', pt: 'A disponibilidade está longe da data de início' },
  "Experienced with these children's ages": {
    es: 'Tiene experiencia con niños de estas edades', fr: "A de l'expérience avec des enfants de cet âge", de: 'Erfahrung mit Kindern in diesem Alter', pt: 'Tem experiência com crianças dessas idades' },
  'Family has an infant; au pair lists no infant experience': {
    es: 'La familia tiene un bebé; el au pair no indica experiencia con bebés', fr: "La famille a un bébé ; l'au pair n'indique aucune expérience avec les bébés",
    de: 'Familie hat ein Baby; Au-pair gibt keine Erfahrung mit Babys an', pt: 'A família tem um bebê; o au pair não informa experiência com bebês' },
  "Has a driver's license": { es: 'Tiene carné de conducir', fr: 'A le permis de conduire', de: 'Hat einen Führerschein', pt: 'Tem carteira de motorista' },
  'Family needs a driver': { es: 'La familia necesita a alguien que conduzca', fr: 'La famille a besoin de quelqu’un qui conduit', de: 'Familie braucht jemanden mit Führerschein', pt: 'A família precisa de alguém que dirija' },
  'Family has pets': { es: 'La familia tiene mascotas', fr: 'La famille a des animaux', de: 'Familie hat Haustiere', pt: 'A família tem animais de estimação' },
  '{country} has no au pair route for this au pair': {
    es: '{country} no tiene vía de au pair para este au pair', fr: "{country} : aucune voie au pair pour cet au pair", de: '{country}: kein Au-pair-Weg für dieses Au-pair', pt: '{country} não tem via de au pair para este au pair' },
  '{country} only has an au pair route for EU/EEA citizens': {
    es: '{country} solo tiene vía de au pair para ciudadanos de la UE/EEE', fr: '{country} : voie au pair réservée aux citoyens UE/EEE',
    de: '{country}: Au-pair-Weg nur für EU/EWR-Bürger', pt: '{country} só tem via de au pair para cidadãos da UE/EEE' },
  "{country}'s au pair visas are currently stalled": {
    es: 'Los visados de au pair de {country} están paralizados', fr: '{country} : les visas au pair sont actuellement bloqués',
    de: '{country}: Au-pair-Visa sind derzeit ausgesetzt', pt: 'Os vistos de au pair de {country} estão parados no momento' },
  "Age {age} is outside {country}'s {min}-{max} range": {
    es: 'Con {age} años queda fuera del rango de {min} a {max} de {country}', fr: "{age} ans : hors de la tranche {min}-{max} ans de {country}",
    de: 'Alter {age} liegt außerhalb von {min}-{max} ({country})', pt: '{age} anos está fora da faixa de {min} a {max} de {country}' },
  // Placement checks (matching.js)
  'No program rules on file for this country; check local regulations.': {
    es: 'No tenemos normas para este país; consulta la normativa local.', fr: "Aucune règle enregistrée pour ce pays ; vérifiez la réglementation locale.",
    de: 'Für dieses Land sind keine Regeln hinterlegt; prüfe die örtlichen Vorschriften.', pt: 'Não temos regras para este país; confira a legislação local.' },
  '{country} currently has no au pair route.': {
    es: '{country} no tiene ahora vía de au pair.', fr: "{country} n'a actuellement aucune voie au pair.", de: '{country} hat derzeit keinen Au-pair-Weg.', pt: '{country} não tem via de au pair no momento.' },
  'This au pair is an EU/EEA citizen, so free movement applies.': {
    es: 'Este au pair es ciudadano de la UE/EEE, así que aplica la libre circulación.', fr: "Cet au pair est citoyen de l'UE/EEE : la libre circulation s'applique.",
    de: 'Dieses Au-pair ist EU/EWR-Bürger, daher gilt die Freizügigkeit.', pt: 'Este au pair é cidadão da UE/EEE, então vale a livre circulação.' },
  "{country}'s au pair visas are currently paused.": {
    es: 'Los visados de au pair de {country} están en pausa.', fr: '{country} : les visas au pair sont actuellement suspendus.',
    de: '{country}: Au-pair-Visa sind derzeit ausgesetzt.', pt: 'Os vistos de au pair de {country} estão suspensos no momento.' },
  'Au pair will be {age} at start; {country} requires {min}-{max}.': {
    es: 'El au pair tendrá {age} años al empezar; {country} exige de {min} a {max}.', fr: "L'au pair aura {age} ans au début ; {country} exige {min}-{max} ans.",
    de: 'Das Au-pair ist zu Beginn {age}; {country} verlangt {min}-{max}.', pt: 'O au pair terá {age} anos no início; {country} exige de {min} a {max}.' },
  '{hours} h/week exceeds the {max} h maximum.': {
    es: '{hours} h/semana supera el máximo de {max} h.', fr: '{hours} h/semaine dépasse le maximum de {max} h.', de: '{hours} Std./Woche überschreitet das Maximum von {max} Std.', pt: '{hours} h/semana passa do máximo de {max} h.' },
  'Pocket money {amount} {currency}/month is below the {min} {currency} minimum.': {
    es: 'El dinero de bolsillo de {amount} {currency}/mes está por debajo del mínimo de {min} {currency}.', fr: "L'argent de poche de {amount} {currency}/mois est inférieur au minimum de {min} {currency}.",
    de: 'Taschengeld von {amount} {currency}/Monat liegt unter dem Minimum von {min} {currency}.', pt: 'A mesada de {amount} {currency}/mês está abaixo do mínimo de {min} {currency}.' },
  'End date must be after start date.': {
    es: 'La fecha de fin debe ser posterior a la de inicio.', fr: 'La date de fin doit être après la date de début.', de: 'Das Enddatum muss nach dem Startdatum liegen.', pt: 'A data de término deve ser depois da data de início.' },
  'Duration of ~{months} months exceeds the {max}-month maximum.': {
    es: 'Una duración de ~{months} meses supera el máximo de {max} meses.', fr: 'Une durée de ~{months} mois dépasse le maximum de {max} mois.',
    de: 'Eine Dauer von ~{months} Monaten überschreitet das Maximum von {max} Monaten.', pt: 'A duração de ~{months} meses passa do máximo de {max} meses.' },
  'Duration of ~{months} months is below the usual {min}-month minimum.': {
    es: 'Una duración de ~{months} meses está por debajo del mínimo habitual de {min} meses.', fr: 'Une durée de ~{months} mois est inférieure au minimum habituel de {min} mois.',
    de: 'Eine Dauer von ~{months} Monaten liegt unter dem üblichen Minimum von {min} Monaten.', pt: 'A duração de ~{months} meses está abaixo do mínimo habitual de {min} meses.' },
  '{country} requires placement through a recognised agency/sponsor.': {
    es: '{country} exige tramitar la estancia con una agencia o patrocinador reconocido.', fr: '{country} exige un placement via une agence ou un sponsor reconnu.',
    de: '{country} verlangt die Vermittlung über eine anerkannte Agentur oder einen Sponsor.', pt: '{country} exige que a estadia seja feita por uma agência ou patrocinador reconhecido.' },
  '{name} started a video call. Tap to join.': {
    es: '{name} ha iniciado una videollamada. Toca para unirte.', fr: '{name} a lancé un appel vidéo. Touchez pour rejoindre.',
    de: '{name} hat einen Videoanruf gestartet. Tippe, um beizutreten.', pt: '{name} iniciou uma videochamada. Toque para entrar.' },
  '{name} changed the au pair agreement. Read it again and sign it.': {
    es: '{name} cambió el acuerdo de au pair. Léelo de nuevo y fírmalo.', fr: "{name} a modifié l'accord au pair. Relisez-le et signez-le.",
    de: '{name} hat die Au-pair-Vereinbarung geändert. Lies sie noch einmal und unterschreibe sie.', pt: '{name} alterou o acordo de au pair. Leia de novo e assine.' },
  '{name} signed the au pair agreement. Read it and sign it too.': {
    es: '{name} firmó el acuerdo de au pair. Léelo y fírmalo tú también.', fr: "{name} a signé l'accord au pair. Lisez-le et signez-le à votre tour.",
    de: '{name} hat die Au-pair-Vereinbarung unterschrieben. Lies sie und unterschreibe auch.', pt: '{name} assinou o acordo de au pair. Leia e assine também.' },
  'Your au pair agreement is signed by both of you.': {
    es: 'Los dos habéis firmado el acuerdo de au pair.', fr: "L'accord au pair est signé par vous deux.",
    de: 'Eure Au-pair-Vereinbarung ist von euch beiden unterschrieben.', pt: 'O acordo de au pair foi assinado por vocês dois.' },
  'PairMundo checked one of your certificates. It now shows a ✔ on your profile.': {
    es: 'PairMundo ha revisado uno de tus certificados. Ahora aparece con un ✔ en tu perfil.', fr: 'PairMundo a vérifié un de vos certificats. Il affiche maintenant un ✔ sur votre profil.',
    de: 'PairMundo hat eines deiner Zertifikate geprüft. Es zeigt jetzt ein ✔ in deinem Profil.', pt: 'A PairMundo verificou um dos seus certificados. Agora ele aparece com um ✔ no seu perfil.' },
  "We couldn't confirm one of your certificates. Open your profile to see why and send a clearer copy.": {
    es: 'No pudimos confirmar uno de tus certificados. Abre tu perfil para ver por qué y envía una copia más clara.', fr: "Nous n'avons pas pu confirmer un de vos certificats. Ouvrez votre profil pour voir pourquoi et envoyez une copie plus nette.",
    de: 'Wir konnten eines deiner Zertifikate nicht bestätigen. Öffne dein Profil, um den Grund zu sehen, und schick eine deutlichere Kopie.', pt: 'Não conseguimos confirmar um dos seus certificados. Abra seu perfil para ver o motivo e envie uma cópia mais nítida.' },
  // The launch-day email (mailer.js launchEmail).
  "The {app} app is here": {
    es: "Ya está aquí la app de {app}", fr: "L'application {app} est là",
    de: "Die {app}-App ist da", pt: "O app do {app} chegou" },
  "Hi!\n\nThe {app} app is now in the app stores. Download it here:": {
    es: "¡Hola!\n\nLa app de {app} ya está en las tiendas de apps. Descárgala aquí:", fr: "Bonjour !\n\nL'application {app} est maintenant disponible dans les stores. Téléchargez-la ici :",
    de: "Hallo!\n\nDie {app}-App ist jetzt in den App-Stores. Hier kannst du sie herunterladen:", pt: "Oi!\n\nO app do {app} já está nas lojas de apps. Baixe aqui:" },
  "Sign in with the same email and password you use on {app}. Your profile, matches and messages are all there.": {
    es: "Inicia sesión con el mismo email y la misma contraseña que usas en {app}. Tu perfil, tus matches y tus mensajes están ahí.", fr: "Connectez-vous avec l'e-mail et le mot de passe que vous utilisez sur {app}. Votre profil, vos matchs et vos messages y sont déjà.",
    de: "Melde dich mit derselben E-Mail-Adresse und demselben Passwort an, die du auf {app} benutzt. Dein Profil, deine Matches und Nachrichten sind alle da.", pt: "Entre com o mesmo e-mail e a mesma senha que você usa no {app}. Seu perfil, seus matches e suas mensagens estão todos lá." },
  "Sign up in the app with this email address ({email}).": {
    es: "Regístrate en la app con esta dirección de email ({email}).", fr: "Inscrivez-vous dans l'application avec cette adresse e-mail ({email}).",
    de: "Registriere dich in der App mit dieser E-Mail-Adresse ({email}).", pt: "Cadastre-se no app com este endereço de e-mail ({email})." },
  "{app} is free for au pairs.": {
    es: "{app} es gratis para au pairs.", fr: "{app} est gratuit pour les au pairs.",
    de: "{app} ist für Au-pairs kostenlos.", pt: "O {app} é grátis para au pairs." },
  "Your family joined early, so you have {days} free days of the Family Pass saved.": {
    es: "Tu familia se unió pronto, así que tienes {days} días gratis de Family Pass guardados.", fr: "Votre famille s'est inscrite tôt : vous avez {days} jours gratuits de Family Pass en réserve.",
    de: "Deine Familie war früh dabei, deshalb hast du {days} Gratistage des Family Pass gespart.", pt: "Sua família entrou cedo, então você tem {days} dias grátis de Family Pass guardados." },
  "Open Family Pass in the app and tap \"Use my {days} free days now\" whenever it suits you.": {
    es: "Abre Family Pass en la app y toca \"Usar mis {days} días gratis ahora\" cuando te venga bien.", fr: "Ouvrez Family Pass dans l'application et touchez « Utiliser mes {days} jours gratuits maintenant » quand cela vous convient.",
    de: "Öffne Family Pass in der App und tippe auf „Meine {days} Gratistage jetzt einlösen“, wann immer es dir passt.", pt: "Abra Family Pass no app e toque em \"Usar meus {days} dias grátis agora\" quando for melhor para você." },
  "You can use them until {date}.": {
    es: "Puedes usarlos hasta el {date}.", fr: "Vous pouvez les utiliser jusqu'au {date}.",
    de: "Du kannst sie bis zum {date} einlösen.", pt: "Você pode usá-los até {date}." },
  "New: Nearby. Meet other au pairs or host families in your city, and join coffee, walks and playdates.": {
    es: "Nuevo: Cerca. Conoce a otras au pairs o familias anfitrionas en tu ciudad y únete a cafés, paseos y quedadas con niños.",
    fr: "Nouveau : À proximité. Rencontrez d'autres au pairs ou familles d'accueil dans votre ville, et rejoignez cafés, balades et après-midi jeux.",
    de: "Neu: In der Nähe. Triff andere Au-pairs oder Gastfamilien in deiner Stadt und komm zu Kaffee, Spaziergängen und Spieltreffen.",
    pt: "Novidade: Por perto. Conheça outras au pairs ou famílias anfitriãs na sua cidade e participe de cafés, passeios e encontros com as crianças." },
  "See you in the app,\nBadji\nCo-founder & Partnerships, {app}": {
    es: "Nos vemos en la app,\nBadji\nCofundador y Alianzas, {app}", fr: "À bientôt dans l'application,\nBadji\nCofondateur et Partenariats, {app}",
    de: "Bis gleich in der App,\nBadji\nMitgründer & Partnerschaften, {app}", pt: "Até já no app,\nBadji\nCofundador e Parcerias, {app}" },
  "See you in the app,\nThe {app} team": {
    es: "Nos vemos en la app,\nEl equipo de {app}", fr: "À bientôt dans l'application,\nL'équipe {app}",
    de: "Bis gleich in der App,\nDein {app}-Team", pt: "Até já no app,\nEquipe {app}" },
  "You got this email because you have a {app} account.": {
    es: "Recibes este email porque tienes una cuenta de {app}.", fr: "Vous recevez cet e-mail parce que vous avez un compte {app}.",
    de: "Du bekommst diese E-Mail, weil du ein {app}-Konto hast.", pt: "Você recebeu este e-mail porque tem uma conta no {app}." },
  "You got this email because you joined the {app} list. To leave the list, open this link: {link}": {
    es: "Recibes este email porque te uniste a la lista de {app}. Para salir de la lista, abre este enlace: {link}", fr: "Vous recevez cet e-mail parce que vous vous êtes inscrit à la liste {app}. Pour quitter la liste, ouvrez ce lien : {link}",
    de: "Du bekommst diese E-Mail, weil du dich auf die {app}-Liste gesetzt hast. Um die Liste zu verlassen, öffne diesen Link: {link}", pt: "Você recebeu este e-mail porque entrou na lista do {app}. Para sair da lista, abra este link: {link}" },
  "Your family profile on {app} is open": {
    es: "Ya puedes crear el perfil de tu familia en {app}", fr: "Le profil de votre famille sur {app} est ouvert",
    de: "Euer Familienprofil auf {app} ist offen", pt: "O perfil da sua família no {app} já está aberto" },
  "Hi!\n\nThanks for joining the {app} list. You don't have to wait for the apps: your family can make its profile on the website today, and au pairs are joining now.": {
    es: "¡Hola!\n\nGracias por unirte a la lista de {app}. No hace falta esperar a las apps: tu familia ya puede crear su perfil en la web, y los au pairs se están uniendo ahora.", fr: "Bonjour !\n\nMerci de vous être inscrit à la liste {app}. Inutile d'attendre les applications : votre famille peut créer son profil sur le site dès aujourd'hui, et des au pairs s'inscrivent en ce moment.",
    de: "Hallo!\n\nDanke, dass du dich auf die {app}-Liste gesetzt hast. Du musst nicht auf die Apps warten: Deine Familie kann ihr Profil schon heute auf der Website anlegen, und gerade melden sich Au-pairs an.", pt: "Olá!\n\nObrigado por entrar na lista do {app}. Não precisa esperar pelos apps: sua família já pode criar o perfil no site hoje, e au pairs estão entrando agora." },
  "It takes about 5 minutes:\n1. Open this link. It opens the sign-up page with your email ({email}) filled in: {link}\n2. Choose a password and create your account.\n3. Enter the 6-digit code we email you, to confirm your email.\n4. Add a photo of your family and a few lines about the help you're looking for.": {
    es: "Se tarda unos 5 minutos:\n1. Abre este enlace. Abre la página de registro con tu email ({email}) ya escrito: {link}\n2. Elige una contraseña y crea tu cuenta.\n3. Escribe el código de 6 cifras que te enviamos por email para confirmarlo.\n4. Añade una foto de tu familia y unas líneas sobre la ayuda que buscas.", fr: "Cela prend environ 5 minutes :\n1. Ouvrez ce lien. Il ouvre la page d'inscription avec votre adresse e-mail ({email}) déjà remplie : {link}\n2. Choisissez un mot de passe et créez votre compte.\n3. Saisissez le code à 6 chiffres que nous vous envoyons par e-mail pour le confirmer.\n4. Ajoutez une photo de votre famille et quelques lignes sur l'aide que vous cherchez.", de: "Das dauert etwa 5 Minuten:\n1. Öffne diesen Link. Er öffnet die Registrierung mit deiner E-Mail-Adresse ({email}) schon eingetragen: {link}\n2. Wähle ein Passwort und erstelle dein Konto.\n3. Gib den 6-stelligen Code ein, den wir dir per E-Mail schicken, um sie zu bestätigen.\n4. Füge ein Foto deiner Familie und ein paar Zeilen über die Hilfe hinzu, die du suchst.", pt: "Leva uns 5 minutos:\n1. Abra este link. Ele abre a página de cadastro com seu e-mail ({email}) já preenchido: {link}\n2. Escolha uma senha e crie sua conta.\n3. Digite o código de 6 dígitos que enviamos por e-mail para confirmá-lo.\n4. Adicione uma foto da sua família e algumas linhas sobre a ajuda que procura." },
  "Au pairs can only like families who have a photo and a few words, so the sooner your profile is there, the sooner they can find you.": {
    es: "Los au pairs solo pueden dar like a familias con foto y unas palabras, así que cuanto antes esté tu perfil, antes te encontrarán.", fr: "Les au pairs ne peuvent liker que les familles qui ont une photo et quelques mots : plus tôt votre profil est en ligne, plus tôt ils vous trouvent.",
    de: "Au-pairs können nur Familien mit Foto und ein paar Worten liken. Je früher dein Profil steht, desto früher finden sie dich.", pt: "Au pairs só podem curtir famílias que têm foto e algumas palavras, então quanto antes seu perfil estiver lá, antes eles encontram vocês." },
  "Your {days} extra free days of the Family Pass are already saved to this email address. Use them whenever it suits you.": {
    es: "Tus {days} días gratis extra de Family Pass ya están guardados en este email. Úsalos cuando te venga bien.", fr: "Vos {days} jours gratuits de Family Pass en plus sont déjà réservés à cette adresse e-mail. Utilisez-les quand cela vous convient.",
    de: "Deine {days} zusätzlichen Gratistage des Family Pass sind schon für diese E-Mail-Adresse gespeichert. Löse sie ein, wann es dir passt.", pt: "Seus {days} dias grátis extras de Family Pass já estão guardados neste e-mail. Use quando for melhor para você." },
  "See you on {app},\nThe {app} team": {
    es: "Nos vemos en {app},\nEl equipo de {app}", fr: "À bientôt sur {app},\nL'équipe {app}",
    de: "Bis bald auf {app},\nDein {app}-Team", pt: "Até já no {app},\nEquipe {app}" },
  "Your family profile is waiting": {
    es: "El perfil de tu familia te espera", fr: "Le profil de votre famille vous attend",
    de: "Euer Familienprofil wartet", pt: "O perfil da sua família está esperando" },
  "Hi!\n\nA quick reminder: your family can already make its {app} profile on the website. Sign up with this email address ({email}) here: {link}": {
    es: "¡Hola!\n\nUn recordatorio rápido: tu familia ya puede crear su perfil de {app} en la web. Regístrate con este email ({email}) aquí: {link}", fr: "Bonjour !\n\nPetit rappel : votre famille peut déjà créer son profil {app} sur le site. Inscrivez-vous avec cette adresse e-mail ({email}) ici : {link}",
    de: "Hallo!\n\nKurze Erinnerung: Deine Familie kann ihr {app}-Profil schon auf der Website anlegen. Registriere dich mit dieser E-Mail-Adresse ({email}) hier: {link}", pt: "Olá!\n\nUm lembrete rápido: sua família já pode criar o perfil no {app} pelo site. Cadastre-se com este e-mail ({email}) aqui: {link}" },
  "Add a photo and a few lines about your family, and au pairs can start liking you.": {
    es: "Añade una foto y unas líneas sobre tu familia, y los au pairs podrán empezar a darte like.", fr: "Ajoutez une photo et quelques lignes sur votre famille, et les au pairs pourront commencer à vous liker.",
    de: "Füge ein Foto und ein paar Zeilen über deine Familie hinzu, dann können Au-pairs dich liken.", pt: "Adicione uma foto e algumas linhas sobre sua família, e os au pairs já podem curtir vocês." },
  "Au pairs can only like families with a photo and a few words. Add yours to your profile; it takes about 5 minutes.": {
    es: "Los au pairs solo pueden dar like a familias con foto y unas palabras. Añade las tuyas a tu perfil; se tarda unos 5 minutos.", fr: "Les au pairs ne peuvent liker que les familles avec une photo et quelques mots. Ajoutez les vôtres à votre profil ; cela prend environ 5 minutes.",
    de: "Au-pairs können nur Familien mit Foto und ein paar Worten liken. Ergänze beides in deinem Profil; das dauert etwa 5 Minuten.", pt: "Au pairs só podem curtir famílias com foto e algumas palavras. Adicione as suas ao perfil; leva uns 5 minutos." },
  "Families can only like au pairs with a photo and a few words. Add yours to your profile; it takes about 5 minutes.": {
    es: "Las familias solo pueden dar like a au pairs con foto y unas palabras. Añade las tuyas a tu perfil; se tarda unos 5 minutos.", fr: "Les familles ne peuvent liker que les au pairs avec une photo et quelques mots. Ajoutez les vôtres à votre profil ; cela prend environ 5 minutes.",
    de: "Familien können nur Au-pairs mit Foto und ein paar Worten liken. Ergänze beides in deinem Profil; das dauert etwa 5 Minuten.", pt: "Famílias só podem curtir au pairs com foto e algumas palavras. Adicione as suas ao perfil; leva uns 5 minutos." },
  "Finish your profile here: {link}": {
    es: "Completa tu perfil aquí: {link}", fr: "Complétez votre profil ici : {link}",
    de: "Vervollständige dein Profil hier: {link}", pt: "Complete seu perfil aqui: {link}" },
  "{sender} sent you a message on PairMundo": {
    es: "{sender} te envió un mensaje en PairMundo", fr: "{sender} vous a envoyé un message sur PairMundo",
    de: "{sender} hat dir auf PairMundo eine Nachricht geschickt", pt: "{sender} enviou uma mensagem para você no PairMundo" },
  "{sender} and {count} more sent you messages on PairMundo": {
    es: "{sender} y {count} más te enviaron mensajes en PairMundo", fr: "{sender} et {count} autres vous ont envoyé des messages sur PairMundo",
    de: "{sender} und {count} weitere haben dir auf PairMundo Nachrichten geschickt", pt: "{sender} e mais {count} enviaram mensagens para você no PairMundo" },
  "Hi {name}! {sender} wrote to you on PairMundo and is waiting for your reply:": {
    es: "¡Hola, {name}! {sender} te escribió en PairMundo y espera tu respuesta:", fr: "Bonjour {name} ! {sender} vous a écrit sur PairMundo et attend votre réponse :",
    de: "Hallo {name}! {sender} hat dir auf PairMundo geschrieben und wartet auf deine Antwort:", pt: "Oi, {name}! {sender} escreveu para você no PairMundo e está esperando sua resposta:" },
  "Hi {name}! {sender} and {count} more wrote to you on PairMundo and are waiting for your reply. The latest:": {
    es: "¡Hola, {name}! {sender} y {count} más te escribieron en PairMundo y esperan tu respuesta. El último:", fr: "Bonjour {name} ! {sender} et {count} autres vous ont écrit sur PairMundo et attendent votre réponse. Le dernier :",
    de: "Hallo {name}! {sender} und {count} weitere haben dir auf PairMundo geschrieben und warten auf deine Antwort. Die neueste:", pt: "Oi, {name}! {sender} e mais {count} escreveram para você no PairMundo e estão esperando sua resposta. A mais recente:" },
  "A quick reply is the best first impression, even just \"Thanks, I'll get back to you tomorrow!\" Reply here: {link}": {
    es: "Una respuesta rápida es la mejor primera impresión, aunque sea solo «¡Gracias, te respondo mañana!». Responde aquí: {link}", fr: "Une réponse rapide, c'est la meilleure première impression, même un simple « Merci, je vous réponds demain ! ». Répondez ici : {link}",
    de: "Eine schnelle Antwort ist der beste erste Eindruck, auch nur „Danke, ich melde mich morgen!“. Hier antworten: {link}", pt: "Uma resposta rápida é a melhor primeira impressão, mesmo que seja só \"Obrigado, respondo amanhã!\". Responda aqui: {link}" },
  "Tip: get the PairMundo app and allow notifications, so new messages reach your phone right away.": {
    es: "Consejo: descarga la app de PairMundo y activa las notificaciones para recibir los mensajes nuevos al instante en tu móvil.", fr: "Astuce : installez l'app PairMundo et autorisez les notifications pour recevoir les nouveaux messages tout de suite sur votre téléphone.",
    de: "Tipp: Hol dir die PairMundo-App und erlaube Benachrichtigungen, dann kommen neue Nachrichten sofort auf dein Handy.", pt: "Dica: baixe o app PairMundo e permita as notificações para receber as novas mensagens na hora no seu celular." },
  "Reply now": {
    es: "Responder ahora", fr: "Répondre maintenant",
    de: "Jetzt antworten", pt: "Responder agora" },
  "Families trust and message verified au pairs first. Verify your ID in Account and safety; it takes about 2 minutes with your passport or ID card and a selfie.": {
    es: "Las familias confían más en las au pairs verificadas y les escriben primero. Verifica tu identidad en Cuenta y seguridad; son unos 2 minutos con tu pasaporte o documento de identidad y una selfie.",
    fr: "Les familles font davantage confiance aux au pairs vérifiés et leur écrivent en premier. Vérifiez votre identité dans Compte et sécurité ; cela prend environ 2 minutes avec votre passeport ou carte d'identité et un selfie.",
    de: "Familien vertrauen verifizierten Au-pairs mehr und schreiben ihnen zuerst. Lass deinen Ausweis unter Konto und Sicherheit prüfen; das dauert etwa 2 Minuten mit Reisepass oder Personalausweis und einem Selfie.",
    pt: "As famílias confiam mais em au pairs verificadas e escrevem para elas primeiro. Verifique sua identidade em Conta e segurança; leva uns 2 minutos com seu passaporte ou documento de identidade e uma selfie." },
  "One last step: verify your ID": {
    es: "Un último paso: verifica tu identidad", fr: "Une dernière étape : vérifiez votre identité",
    de: "Ein letzter Schritt: Lass deinen Ausweis prüfen", pt: "Um último passo: verifique sua identidade" },
  "Verify your ID here: {link}": {
    es: "Verifica tu identidad aquí: {link}", fr: "Vérifiez votre identité ici : {link}",
    de: "Lass deinen Ausweis hier prüfen: {link}", pt: "Verifique sua identidade aqui: {link}" },
  "Hi!\n\nThanks for joining the {app} list. You don't have to wait for the apps: we've started your profile with the details you gave us, so you only need a few minutes to finish it.": {
    es: "¡Hola!\n\nGracias por unirte a la lista de {app}. No hace falta esperar a las apps: hemos empezado tu perfil con los datos que nos diste, así que solo necesitas unos minutos para completarlo.", fr: "Bonjour !\n\nMerci de vous être inscrit à la liste {app}. Inutile d'attendre les applications : nous avons commencé votre profil avec les informations que vous nous avez données, il ne vous faut que quelques minutes pour le terminer.",
    de: "Hallo!\n\nDanke, dass du dich auf die {app}-Liste gesetzt hast. Du musst nicht auf die Apps warten: Wir haben dein Profil mit deinen Angaben schon angelegt, du brauchst nur ein paar Minuten, um es fertigzustellen.", pt: "Olá!\n\nObrigado por entrar na lista do {app}. Não precisa esperar pelos apps: começamos seu perfil com os dados que você nos deu, então só faltam alguns minutos para terminá-lo." },
  "Your profile is hidden. Nobody can see it or match with you until you finish it yourself.": {
    es: "Tu perfil está oculto. Nadie puede verlo ni hacer match contigo hasta que lo completes tú.", fr: "Votre profil est masqué. Personne ne peut le voir ni matcher avec vous tant que vous ne l'avez pas terminé vous-même.",
    de: "Dein Profil ist verborgen. Niemand kann es sehen oder mit dir matchen, bis du es selbst fertigstellst.", pt: "Seu perfil está oculto. Ninguém pode vê-lo nem dar match com você até que você mesmo o termine." },
  "To finish it:\n1. Open your personal link: {link}\n2. Add your name and choose a password. Opening the link confirms your email ({email}), so there's no code to type.\n3. Add a photo and a few lines about yourself.": {
    es: "Para completarlo:\n1. Abre tu enlace personal: {link}\n2. Añade tu nombre y elige una contraseña. Al abrir el enlace se confirma tu email ({email}), así que no tienes que escribir ningún código.\n3. Añade una foto y unas líneas sobre ti.", fr: "Pour le terminer :\n1. Ouvrez votre lien personnel : {link}\n2. Ajoutez votre nom et choisissez un mot de passe. Ouvrir le lien confirme votre adresse e-mail ({email}), vous n'avez donc aucun code à saisir.\n3. Ajoutez une photo et quelques lignes sur vous.",
    de: "So stellst du es fertig:\n1. Öffne deinen persönlichen Link: {link}\n2. Gib deinen Namen ein und wähle ein Passwort. Das Öffnen des Links bestätigt deine E-Mail-Adresse ({email}), du musst also keinen Code eingeben.\n3. Füge ein Foto und ein paar Zeilen über dich hinzu.", pt: "Para terminar:\n1. Abra seu link pessoal: {link}\n2. Adicione seu nome e escolha uma senha. Abrir o link confirma seu e-mail ({email}), então não há código para digitar.\n3. Adicione uma foto e algumas linhas sobre você." },
  "Families can only like au pairs with a photo and a few words, so the sooner your profile is done, the sooner they can find you.": {
    es: "Las familias solo pueden dar like a au pairs con foto y unas palabras, así que cuanto antes esté listo tu perfil, antes te encontrarán.", fr: "Les familles ne peuvent liker que les au pairs avec une photo et quelques mots : plus tôt votre profil est prêt, plus tôt elles vous trouvent.",
    de: "Familien können nur Au-pairs mit Foto und ein paar Worten liken. Je früher dein Profil fertig ist, desto früher finden sie dich.", pt: "Famílias só podem curtir au pairs com foto e algumas palavras, então quanto antes seu perfil estiver pronto, antes elas encontram você." },
  "The link asks whether you're a host family or an au pair, then takes you to your profile.": {
    es: "El enlace te pregunta si eres una familia de acogida o au pair y luego te lleva a tu perfil.", fr: "Le lien vous demande si vous êtes une famille d'accueil ou un au pair, puis vous emmène vers votre profil.",
    de: "Der Link fragt, ob du Gastfamilie oder Au-pair bist, und bringt dich dann zu deinem Profil.", pt: "O link pergunta se você é uma família anfitriã ou au pair e depois leva você ao seu perfil." },
  "Your {early} extra free days of the Family Pass are already saved to this profile. Use them whenever it suits you.": {
    es: "Tus {early} días gratis extra de Family Pass ya están guardados en este perfil. Úsalos cuando te venga bien.", fr: "Vos {early} jours gratuits de Family Pass en plus sont déjà réservés à ce profil. Utilisez-les quand cela vous convient.",
    de: "Deine {early} zusätzlichen Gratistage des Family Pass sind schon in diesem Profil gespeichert. Löse sie ein, wann es dir passt.", pt: "Seus {early} dias grátis extras de Family Pass já estão guardados neste perfil. Use quando for melhor para você." },
  "The link is only for you, so please don't forward it. It works for {days} days. If you don't want a profile, ignore this email: nothing is shown, and we don't keep a profile you never finish.": {
    es: "El enlace es solo para ti, así que no lo reenvíes. Funciona durante {days} días. Si no quieres un perfil, ignora este email: no se muestra nada y no guardamos un perfil que nunca completes.", fr: "Le lien est réservé à vous, merci de ne pas le transférer. Il fonctionne pendant {days} jours. Si vous ne voulez pas de profil, ignorez cet e-mail : rien n'est affiché, et nous ne gardons pas un profil que vous ne terminez jamais.",
    de: "Der Link ist nur für dich, bitte leite ihn nicht weiter. Er funktioniert {days} Tage lang. Wenn du kein Profil möchtest, ignoriere diese E-Mail: Es wird nichts angezeigt, und ein Profil, das du nie fertigstellst, behalten wir nicht.", pt: "O link é só para você, então não o encaminhe. Ele funciona por {days} dias. Se não quiser um perfil, ignore este e-mail: nada é mostrado, e não guardamos um perfil que você nunca terminar." },
  "Hi!\n\nA quick reminder: the {app} profile we started for you when you joined the list is still waiting. It stays hidden until you finish it. Here is a fresh personal link: {link}": {
    es: "¡Hola!\n\nUn recordatorio rápido: el perfil de {app} que empezamos para ti cuando te uniste a la lista te sigue esperando. Está oculto hasta que lo completes. Aquí tienes un nuevo enlace personal: {link}", fr: "Bonjour !\n\nPetit rappel : le profil {app} que nous avons commencé pour vous lors de votre inscription à la liste vous attend toujours. Il reste masqué tant que vous ne l'avez pas terminé. Voici un nouveau lien personnel : {link}",
    de: "Hallo!\n\nKurze Erinnerung: Das {app}-Profil, das wir für dich angelegt haben, als du dich auf die Liste gesetzt hast, wartet noch auf dich. Es bleibt verborgen, bis du es fertigstellst. Hier ist ein neuer persönlicher Link: {link}", pt: "Olá!\n\nUm lembrete rápido: o perfil no {app} que começamos para você quando entrou na lista ainda está esperando. Ele fica oculto até você terminá-lo. Aqui está um novo link pessoal: {link}" },
  "Best,": {
    es: "Un saludo,", fr: "Bien cordialement,",
    de: "Viele Grüße", pt: "Um abraço," },
  "Your {app} profile is still waiting for you": {
    es: "Tu perfil de {app} te sigue esperando", fr: "Votre profil {app} vous attend toujours",
    de: "Dein {app}-Profil wartet noch auf dich", pt: "Seu perfil no {app} ainda está esperando por você" },
  "Your family profile on {app} is ready to finish": {
    es: "El perfil de tu familia en {app} está listo para completar", fr: "Le profil de votre famille sur {app} est prêt à être terminé",
    de: "Euer Familienprofil auf {app} ist bereit zum Fertigstellen", pt: "O perfil da sua família no {app} está pronto para terminar" },
  "Your au pair profile on {app} is ready to finish": {
    es: "Tu perfil de au pair en {app} está listo para completar", fr: "Votre profil d'au pair sur {app} est prêt à être terminé",
    de: "Dein Au-pair-Profil auf {app} ist bereit zum Fertigstellen", pt: "Seu perfil de au pair no {app} está pronto para terminar" },
  "Your {app} profile is ready to finish": {
    es: "Tu perfil de {app} está listo para completar", fr: "Votre profil {app} est prêt à être terminé",
    de: "Dein {app}-Profil ist bereit zum Fertigstellen", pt: "Seu perfil no {app} está pronto para terminar" },
  "Your au pair could be one swipe away": {
    es: "Tu au pair podría estar a un solo swipe", fr: "Votre au pair est peut-être à un swipe de vous",
    de: "Dein Au-pair ist vielleicht nur einen Swipe entfernt", pt: "Sua au pair pode estar a um swipe de distância" },
  "Your host family could be one swipe away": {
    es: "Tu familia de acogida podría estar a un solo swipe", fr: "Votre famille d'accueil est peut-être à un swipe de vous",
    de: "Deine Gastfamilie ist vielleicht nur einen Swipe entfernt", pt: "Sua família anfitriã pode estar a um swipe de distância" },
  "Your next adventure could be one swipe away": {
    es: "Tu próxima aventura podría estar a un solo swipe", fr: "Votre prochaine aventure est peut-être à un swipe de vous",
    de: "Dein nächstes Abenteuer ist vielleicht nur einen Swipe entfernt", pt: "Sua próxima aventura pode estar a um swipe de distância" },
  "It stays hidden until you finish it. Here is a fresh personal link.": {
    es: "Está oculto hasta que lo completes. Aquí tienes un nuevo enlace personal.", fr: "Il reste masqué tant que vous ne l'avez pas terminé. Voici un nouveau lien personnel.",
    de: "Es bleibt verborgen, bis du es fertigstellst. Hier ist ein neuer persönlicher Link.", pt: "Ele fica oculto até você terminá-lo. Aqui está um novo link pessoal." },
  "We've started your profile with the details you gave us. Finish it in about 5 minutes and start matching.": {
    es: "Hemos empezado tu perfil con los datos que nos diste. Complétalo en unos 5 minutos y empieza a hacer match.", fr: "Nous avons commencé votre profil avec les informations que vous nous avez données. Terminez-le en 5 minutes environ et commencez à matcher.",
    de: "Wir haben dein Profil mit deinen Angaben schon angelegt. Stell es in etwa 5 Minuten fertig und fang an zu matchen.", pt: "Começamos seu perfil com os dados que você nos deu. Termine em uns 5 minutos e comece a dar match." },
  'Get the app': {
    es: 'Descarga la app', fr: "Télécharger l'app", de: 'App holen', pt: 'Baixar o app', sv: 'Hämta appen' },
  'Make our family profile': {
    es: 'Crear nuestro perfil familiar', fr: 'Créer notre profil famille', de: 'Unser Familienprofil erstellen', pt: 'Criar nosso perfil de família', sv: 'Skapa vår familjeprofil' },
  "Finish my profile": {
    es: "Completar mi perfil", fr: "Terminer mon profil",
    de: "Profil fertigstellen", pt: "Terminar meu perfil" },
  "Your link is inside": {
    es: "Tu enlace está dentro", fr: "Votre lien est ici",
    de: "Dein Link ist hier drin", pt: "Seu link está aqui" },
  "You're one of the first 🎉": {
    es: "Eres de los primeros 🎉", fr: "Vous faites partie des premiers 🎉",
    de: "Du bist unter den Ersten 🎉", pt: "Você está entre os primeiros 🎉" },
  "The PairMundo app: profiles with a match score, and buttons to like or super like": {
    es: "La app PairMundo: perfiles con porcentaje de match y botones para dar like o súper like", fr: "L'application PairMundo : des profils avec un score de match, et des boutons pour liker ou super liker",
    de: "Die PairMundo-App: Profile mit Match-Wert und Buttons zum Liken oder Super-Liken", pt: "O app PairMundo: perfis com porcentagem de match e botões para curtir ou super curtir" },
  "3 quick steps": {
    es: "3 pasos rápidos", fr: "3 étapes rapides",
    de: "3 schnelle Schritte", pt: "3 passos rápidos" },
  "Tap the button.": {
    es: "Pulsa el botón.", fr: "Appuyez sur le bouton.",
    de: "Tippe auf den Button.", pt: "Toque no botão." },
  "Add your name and choose a password. No code to type.": {
    es: "Añade tu nombre y elige una contraseña. Sin códigos.", fr: "Ajoutez votre nom et choisissez un mot de passe. Aucun code à saisir.",
    de: "Gib deinen Namen ein und wähle ein Passwort. Kein Code nötig.", pt: "Adicione seu nome e escolha uma senha. Sem código para digitar." },
  "Add a photo and a few lines about yourself.": {
    es: "Añade una foto y unas líneas sobre ti.", fr: "Ajoutez une photo et quelques lignes sur vous.",
    de: "Füge ein Foto und ein paar Zeilen über dich hinzu.", pt: "Adicione uma foto e algumas linhas sobre você." },
  "Swipe, match and chat in the PairMundo app": {
    es: "Desliza, haz match y chatea en la app PairMundo", fr: "Swipez, matchez et discutez dans l'application PairMundo",
    de: "Swipen, matchen und chatten in der PairMundo-App", pt: "Deslize, dê match e converse no app PairMundo" },
  "Swipe": {
    es: "Desliza", fr: "Swipez",
    de: "Swipen", pt: "Deslize" },
  "Browse profiles that fit you, each with a match score.": {
    es: "Mira perfiles que encajan contigo, cada uno con su porcentaje de match.", fr: "Parcourez les profils qui vous correspondent, chacun avec un score de match.",
    de: "Entdecke Profile, die zu dir passen, jedes mit Match-Wert.", pt: "Veja perfis que combinam com você, cada um com porcentagem de match." },
  "Match": {
    es: "Haz match", fr: "Matchez",
    de: "Matchen", pt: "Dê match" },
  "Like each other and it's a match.": {
    es: "Si os gustáis mutuamente, es un match.", fr: "Vous vous likez mutuellement, et c'est un match.",
    de: "Ihr mögt euch beide, und es ist ein Match.", pt: "Curtiram um ao outro? É match." },
  "Chat and video call": {
    es: "Chatea y haz videollamadas", fr: "Discutez et faites des appels vidéo",
    de: "Chatten und Videoanrufe", pt: "Converse e faça chamadas de vídeo" },
  "Get to know each other before you decide.": {
    es: "Conoceos antes de decidir.", fr: "Apprenez à vous connaître avant de décider.",
    de: "Lernt euch kennen, bevor ihr entscheidet.", pt: "Conheçam-se antes de decidir." },
  "Button not working? Copy this link into your browser:": {
    es: "¿El botón no funciona? Copia este enlace en tu navegador:", fr: "Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :",
    de: "Button funktioniert nicht? Kopiere diesen Link in deinen Browser:", pt: "O botão não funciona? Copie este link no seu navegador:" },
  "Your count of {flyers} flyers in {area} was approved. {amount} is added to your pay.": {
    es: "Tu recuento de {flyers} folletos en {area} está aprobado. Se suman {amount} a tu pago.", fr: "Votre décompte de {flyers} flyers à {area} est approuvé. {amount} s'ajoutent à votre paie.",
    de: "Deine Zählung von {flyers} Flyern in {area} wurde bestätigt. {amount} kommen zu deiner Vergütung dazu.", pt: "Sua contagem de {flyers} folhetos em {area} foi aprovada. {amount} foram somados ao seu pagamento." },
  "Your count of {flyers} flyers in {area} wasn't approved. Open your page to see why.": {
    es: "Tu recuento de {flyers} folletos en {area} no se ha aprobado. Abre tu página para ver por qué.", fr: "Votre décompte de {flyers} flyers à {area} n'a pas été approuvé. Ouvrez votre page pour savoir pourquoi.",
    de: "Deine Zählung von {flyers} Flyern in {area} wurde nicht bestätigt. Öffne deine Seite, um den Grund zu sehen.", pt: "Sua contagem de {flyers} folhetos em {area} não foi aprovada. Abra sua página para ver o motivo." },
  "PairMundo paid you {amount} for your flyer deliveries. Thank you!": {
    es: "PairMundo te ha pagado {amount} por tus repartos de folletos. ¡Gracias!", fr: "PairMundo vous a versé {amount} pour vos distributions de flyers. Merci !",
    de: "PairMundo hat dir {amount} für deine Flyer-Verteilungen ausgezahlt. Danke!", pt: "A PairMundo pagou {amount} pelas suas entregas de folhetos. Obrigado!" },
  '{agency} left PairMundo. Your account, matches, messages and placements stay yours.': {
    es: '{agency} ha dejado PairMundo. Tu cuenta, tus matches, mensajes y colocaciones siguen siendo tuyos.', fr: '{agency} a quitté PairMundo. Votre compte, vos matchs, messages et placements restent à vous.',
    de: '{agency} hat PairMundo verlassen. Dein Konto, deine Matches, Nachrichten und Vermittlungen bleiben deine.', pt: '{agency} saiu da PairMundo. Sua conta, seus matches, mensagens e colocações continuam sendo seus.' },
  "Don't want news emails from PairMundo? Unsubscribe here: {url}": {
    es: "¿No quieres recibir novedades de PairMundo por email? Date de baja aquí: {url}", fr: "Vous ne voulez plus recevoir les nouvelles de PairMundo par e-mail ? Désabonnez-vous ici : {url}",
    de: "Keine Neuigkeiten von PairMundo mehr per E-Mail? Hier abmelden: {url}", pt: "Não quer receber novidades da PairMundo por email? Cancele a inscrição aqui: {url}" },
  "Open PairMundo": {
    es: "Abrir PairMundo", fr: "Ouvrir PairMundo",
    de: "PairMundo öffnen", pt: "Abrir a PairMundo" },
  "You're unsubscribed. We won't send you news emails. You still get emails about your account, and you can turn news back on in Account and safety.": {
    es: "Te has dado de baja. No te enviaremos más novedades por email. Seguirás recibiendo emails sobre tu cuenta, y puedes volver a activar las novedades en Cuenta y seguridad.", fr: "Vous êtes désabonné. Nous ne vous enverrons plus de nouvelles par e-mail. Vous recevez toujours les e-mails concernant votre compte, et vous pouvez réactiver les nouvelles dans Compte et sécurité.",
    de: "Du bist abgemeldet. Wir schicken dir keine Neuigkeiten mehr per E-Mail. E-Mails zu deinem Konto bekommst du weiterhin, und unter Konto und Sicherheit kannst du die Neuigkeiten wieder einschalten.", pt: "Inscrição cancelada. Não enviaremos mais novidades por email. Você continua recebendo emails sobre sua conta e pode reativar as novidades em Conta e segurança." },
  "This link is not valid.": {
    es: "Este enlace no es válido.", fr: "Ce lien n'est pas valide.",
    de: "Dieser Link ist ungültig.", pt: "Este link não é válido." },
  "{name}, an au pair near you, said hi. Open Nearby to answer.": {
    es: "{name}, una au pair cerca de ti, te ha saludado. Abre Cerca para responder.", fr: "{name}, au pair près de chez vous, vous a dit bonjour. Ouvrez À proximité pour répondre.",
    de: "{name}, ein Au-pair in deiner Nähe, hat Hallo gesagt. Öffne In der Nähe, um zu antworten.", pt: "{name}, au pair perto de você, disse oi. Abra Por perto para responder." },
  "{name}, a family near you, said hi. Open Nearby to answer.": {
    es: "{name}, una familia cerca de ti, te ha saludado. Abre Cerca para responder.", fr: "{name}, une famille près de chez vous, vous a dit bonjour. Ouvrez À proximité pour répondre.",
    de: "{name}, eine Familie in deiner Nähe, hat Hallo gesagt. Öffne In der Nähe, um zu antworten.", pt: "{name}, uma família perto de você, disse oi. Abra Por perto para responder." },
  "{name} said hi back. You can chat now.": {
    es: "{name} te ha devuelto el saludo. Ya podéis chatear.", fr: "{name} vous a répondu. Vous pouvez discuter maintenant.",
    de: "{name} hat zurückgegrüßt. Ihr könnt jetzt chatten.", pt: "{name} respondeu o seu oi. Vocês já podem conversar." },
  "{agency} invited you to a meetup in {city}: {title}": {
    es: "{agency} te invita a un encuentro en {city}: {title}", fr: "{agency} vous invite à une rencontre à {city} : {title}",
    de: "{agency} lädt dich zu einem Treffen in {city} ein: {title}", pt: "{agency} convidou você para um encontro em {city}: {title}" },
  "{name} is coming to {title}.": {
    es: "{name} viene a {title}.", fr: "{name} vient à {title}.",
    de: "{name} kommt zu {title}.", pt: "{name} vai a {title}." },
  "{title} was cancelled.": {
    es: "{title} se ha cancelado.", fr: "{title} a été annulé.",
    de: "{title} wurde abgesagt.", pt: "{title} foi cancelado." },  // The onboarding email every new au pair and family gets (mailer.js welcomeEmail).
  "Welcome to {app}! Let's find your host family": {
    es: "¡Bienvenido/a a {app}! Vamos a encontrar tu familia anfitriona", fr: "Bienvenue sur {app} ! Trouvons votre famille d'accueil",
    de: "Willkommen bei {app}! Lass uns deine Gastfamilie finden", pt: "Boas-vindas ao {app}! Vamos encontrar sua família anfitriã" },
  "Welcome to {app}! Let's find your au pair": {
    es: "¡Bienvenidos a {app}! Vamos a encontrar vuestro au pair", fr: "Bienvenue sur {app} ! Trouvons votre au pair",
    de: "Willkommen bei {app}! Lasst uns euer Au-pair finden", pt: "Boas-vindas ao {app}! Vamos encontrar seu au pair" },
  "Hi {name},": {
    es: "Hola, {name}:", fr: "Bonjour {name},",
    de: "Hallo {name},", pt: "Olá, {name}," },
  "Hi!": {
    es: "¡Hola!", fr: "Bonjour !",
    de: "Hallo!", pt: "Olá!" },
  "Welcome to {app}! Your account is ready. Three quick steps and you can start matching:": {
    es: "¡Bienvenido/a a {app}! Tu cuenta está lista. Tres pasos rápidos y podrás empezar a hacer match:", fr: "Bienvenue sur {app} ! Votre compte est prêt. Trois étapes rapides et vous pouvez commencer à matcher :",
    de: "Willkommen bei {app}! Dein Konto ist bereit. Drei schnelle Schritte, und du kannst loslegen:", pt: "Boas-vindas ao {app}! Sua conta está pronta. Três passos rápidos e você já pode começar a dar match:" },
  "Add a smiling photo and a few lines about yourself. Families can only like au pairs with a photo and a few words.": {
    es: "Añade una foto sonriente y unas líneas sobre ti. Las familias solo pueden dar like a au pairs con foto y unas palabras.", fr: "Ajoutez une photo souriante et quelques lignes sur vous. Les familles ne peuvent liker que les au pairs avec une photo et quelques mots.",
    de: "Füge ein Foto mit einem Lächeln und ein paar Zeilen über dich hinzu. Familien können nur Au-pairs mit Foto und ein paar Worten liken.", pt: "Adicione uma foto sorrindo e algumas linhas sobre você. As famílias só podem curtir au pairs com foto e algumas palavras." },
  "Tell families about your childcare experience, your languages and when you can start.": {
    es: "Cuéntales a las familias tu experiencia cuidando niños, tus idiomas y cuándo puedes empezar.", fr: "Parlez aux familles de votre expérience avec les enfants, de vos langues et de la date à laquelle vous pouvez commencer.",
    de: "Erzähl den Familien von deiner Erfahrung mit Kindern, deinen Sprachen und wann du anfangen kannst.", pt: "Conte às famílias sobre sua experiência com crianças, seus idiomas e quando você pode começar." },
  "Swipe through host families. When you like each other, it's a match and you can chat.": {
    es: "Desliza entre familias anfitrionas. Cuando os gustáis mutuamente, es un match y podéis chatear.", fr: "Parcourez les familles d'accueil. Quand vous vous likez mutuellement, c'est un match et vous pouvez discuter.",
    de: "Swipe durch Gastfamilien. Wenn ihr euch gegenseitig mögt, ist es ein Match und ihr könnt chatten.", pt: "Deslize pelas famílias anfitriãs. Quando vocês se curtem, é um match e vocês podem conversar." },
  "Add a photo of your family and a few lines about your home and the help you need. Au pairs can only like families with a photo and a few words.": {
    es: "Añadid una foto de vuestra familia y unas líneas sobre vuestro hogar y la ayuda que necesitáis. Los au pairs solo pueden dar like a familias con foto y unas palabras.", fr: "Ajoutez une photo de votre famille et quelques lignes sur votre foyer et l'aide dont vous avez besoin. Les au pairs ne peuvent liker que les familles avec une photo et quelques mots.",
    de: "Fügt ein Foto eurer Familie und ein paar Zeilen über euer Zuhause und die Hilfe, die ihr braucht, hinzu. Au-pairs können nur Familien mit Foto und ein paar Worten liken.", pt: "Adicione uma foto da sua família e algumas linhas sobre sua casa e a ajuda de que precisa. Os au pairs só podem curtir famílias com foto e algumas palavras." },
  "Tell au pairs when you'd like them to start, the languages you speak and the weekly hours.": {
    es: "Contad a los au pairs cuándo os gustaría que empezaran, los idiomas que habláis y las horas semanales.", fr: "Indiquez aux au pairs quand vous aimeriez qu'ils commencent, les langues que vous parlez et les heures par semaine.",
    de: "Sagt den Au-pairs, wann sie anfangen sollen, welche Sprachen ihr sprecht und wie viele Stunden pro Woche es sind.", pt: "Conte aos au pairs quando você gostaria que começassem, os idiomas que vocês falam e as horas semanais." },
  "Swipe through au pairs. When you like each other, it's a match and you can chat.": {
    es: "Desliza entre au pairs. Cuando os gustáis mutuamente, es un match y podéis chatear.", fr: "Parcourez les au pairs. Quand vous vous likez mutuellement, c'est un match et vous pouvez discuter.",
    de: "Swipt durch Au-pairs. Wenn ihr euch gegenseitig mögt, ist es ein Match und ihr könnt chatten.", pt: "Deslize pelos au pairs. Quando vocês se curtem, é um match e vocês podem conversar." },
  "Profiles with a few photos get the most likes.": {
    es: "Los perfiles con varias fotos reciben más likes.", fr: "Les profils avec plusieurs photos reçoivent le plus de likes.",
    de: "Profile mit ein paar Fotos bekommen die meisten Likes.", pt: "Perfis com algumas fotos recebem mais curtidas." },
  "For your safety, keep your chats on {app} until you have met on a video call.": {
    es: "Por tu seguridad, mantén las conversaciones en {app} hasta que os hayáis visto en una videollamada.", fr: "Pour votre sécurité, gardez vos échanges sur {app} jusqu'à ce que vous vous soyez vus en appel vidéo.",
    de: "Zu deiner Sicherheit: Bleib mit deinen Chats auf {app}, bis ihr euch per Videoanruf gesehen habt.", pt: "Para sua segurança, mantenha as conversas no {app} até vocês se verem por videochamada." },
  "Welcome aboard,": {
    es: "Bienvenido/a a bordo,", fr: "Bienvenue à bord,",
    de: "Willkommen an Bord,", pt: "Boas-vindas a bordo," },
  "Welcome aboard 🎉": {
    es: "Bienvenido/a a bordo 🎉", fr: "Bienvenue à bord 🎉",
    de: "Willkommen an Bord 🎉", pt: "Boas-vindas a bordo 🎉" },
  "Co-founder & Partnerships, {app}": {
    es: "Cofundador y Alianzas, {app}", fr: "Cofondateur et Partenariats, {app}",
    de: "Mitgründer & Partnerschaften, {app}", pt: "Cofundador e Parcerias, {app}" },
  "You got this email because you created a {app} account.": {
    es: "Recibes este email porque has creado una cuenta en {app}.", fr: "Vous recevez cet e-mail car vous avez créé un compte {app}.",
    de: "Du bekommst diese E-Mail, weil du ein {app}-Konto erstellt hast.", pt: "Você recebeu este e-mail porque criou uma conta no {app}." },
  // The matching journey (journey.js): emails and reminders at every step of a match and placement.
  "overdue": {
    es: "vencido", fr: "en retard",
    de: "überfällig", pt: "atrasado" },
  "Look at their profile and accept if you would like to chat.": {
    es: "Mira su perfil y acepta si te gustaría hablar.", fr: "Regardez son profil et acceptez si vous aimeriez discuter.",
    de: "Schau dir das Profil an und nimm an, wenn du chatten möchtest.", pt: "Veja o perfil e aceite se quiser conversar." },
  "See the request": {
    es: "Ver la solicitud", fr: "Voir la demande",
    de: "Anfrage ansehen", pt: "Ver o pedido" },
  "Here is how it goes from here:": {
    es: "Así sigue a partir de ahora:", fr: "Voici la suite :",
    de: "So geht es jetzt weiter:", pt: "Veja como continua daqui:" },
  "1. Say hello and get to know each other in your chat.": {
    es: "1. Saluda y conoceos en vuestro chat.", fr: "1. Dites bonjour et faites connaissance dans votre discussion.",
    de: "1. Sag Hallo und lernt euch im Chat kennen.", pt: "1. Diga olá e conheçam-se no chat." },
  "2. Meet on a video call.": {
    es: "2. Veos en una videollamada.", fr: "2. Rencontrez-vous en appel vidéo.",
    de: "2. Trefft euch per Videoanruf.", pt: "2. Conversem por videochamada." },
  "3. Agree on dates and propose a placement in the app. PairMundo checks it against the country rules.": {
    es: "3. Acordad las fechas y proponed una estancia en la app. PairMundo la comprueba con las normas del país.", fr: "3. Mettez-vous d'accord sur les dates et proposez un placement dans l'app. PairMundo le vérifie selon les règles du pays.",
    de: "3. Einigt euch auf Termine und schlagt in der App eine Vermittlung vor. PairMundo prüft sie anhand der Regeln des Landes.", pt: "3. Combinem as datas e proponham uma estadia no app. O PairMundo confere as regras do país." },
  "4. Confirm it, sign the au pair agreement together and work through your checklist.": {
    es: "4. Confirmadla, firmad juntos el acuerdo de au pair y completad vuestra lista.", fr: "4. Confirmez-le, signez ensemble le contrat au pair et avancez dans votre liste.",
    de: "4. Bestätigt sie, unterschreibt gemeinsam den Au-pair-Vertrag und arbeitet eure Checkliste ab.", pt: "4. Confirmem, assinem juntos o acordo de au pair e completem a lista." },
  "Say hello": {
    es: "Saluda", fr: "Dire bonjour",
    de: "Hallo sagen", pt: "Dizer olá" },
  "{name} proposed a placement: {start} to {end}, {hours} hours a week, {money} pocket money a month.": {
    es: "{name} ha propuesto una estancia: del {start} al {end}, {hours} horas a la semana, {money} de dinero de bolsillo al mes.", fr: "{name} a proposé un placement : du {start} au {end}, {hours} heures par semaine, {money} d'argent de poche par mois.",
    de: "{name} hat eine Vermittlung vorgeschlagen: {start} bis {end}, {hours} Stunden pro Woche, {money} Taschengeld im Monat.", pt: "{name} propôs uma estadia: de {start} a {end}, {hours} horas por semana, {money} de mesada por mês." },
  "Read it, and confirm it if it suits you. If something should change, tell them in your chat first.": {
    es: "Léela y confírmala si te va bien. Si algo debería cambiar, díselo antes en vuestro chat.", fr: "Lisez-le et confirmez-le s'il vous convient. Si quelque chose doit changer, dites-le d'abord dans votre discussion.",
    de: "Lies sie und bestätige sie, wenn sie passt. Wenn sich etwas ändern soll, sag es zuerst im Chat.", pt: "Leia e confirme se servir para você. Se algo precisar mudar, diga primeiro no chat." },
  "Review the placement": {
    es: "Revisar la estancia", fr: "Voir le placement",
    de: "Vermittlung ansehen", pt: "Ver a estadia" },
  "Your placement is confirmed 🎉": {
    es: "Tu estancia está confirmada 🎉", fr: "Votre placement est confirmé 🎉",
    de: "Eure Vermittlung ist bestätigt 🎉", pt: "Sua estadia está confirmada 🎉" },
  "Here is what comes next:": {
    es: "Esto es lo que viene ahora:", fr: "Voici la suite :",
    de: "Das kommt als Nächstes:", pt: "Veja os próximos passos:" },
  "1. Sign the au pair agreement together.": {
    es: "1. Firmad juntos el acuerdo de au pair.", fr: "1. Signez ensemble le contrat au pair.",
    de: "1. Unterschreibt gemeinsam den Au-pair-Vertrag.", pt: "1. Assinem juntos o acordo de au pair." },
  "2. Work through your checklist: visa, insurance and travel.": {
    es: "2. Completa tu lista: visado, seguro y viaje.", fr: "2. Avancez dans votre liste : visa, assurance et voyage.",
    de: "2. Arbeite deine Checkliste ab: Visum, Versicherung und Reise.", pt: "2. Complete sua lista: visto, seguro e viagem." },
  "3. Mark the placement as started on the first day of the stay.": {
    es: "3. Marca la estancia como iniciada el primer día.", fr: "3. Indiquez que le placement a commencé le premier jour du séjour.",
    de: "3. Markiere die Vermittlung am ersten Tag des Aufenthalts als begonnen.", pt: "3. Marque a estadia como iniciada no primeiro dia." },
  "4. Leave each other a review when it ends.": {
    es: "4. Dejaos una reseña cuando termine.", fr: "4. Laissez-vous un avis à la fin.",
    de: "4. Bewertet euch gegenseitig, wenn sie endet.", pt: "4. Deixem uma avaliação um para o outro quando terminar." },
  "We'll remind you of each step.": {
    es: "Te recordaremos cada paso.", fr: "Nous vous rappellerons chaque étape.",
    de: "Wir erinnern dich an jeden Schritt.", pt: "Vamos lembrar você de cada passo." },
  "Open the agreement": {
    es: "Abrir el acuerdo", fr: "Ouvrir le contrat",
    de: "Vertrag öffnen", pt: "Abrir o acordo" },
  "Open your checklist": {
    es: "Abrir tu lista", fr: "Ouvrir votre liste",
    de: "Checkliste öffnen", pt: "Abrir sua lista" },
  "It takes two minutes and helps the next families and au pairs choose well.": {
    es: "Lleva dos minutos y ayuda a las próximas familias y au pairs a elegir bien.", fr: "Cela prend deux minutes et aide les prochaines familles et au pairs à bien choisir.",
    de: "Das dauert zwei Minuten und hilft den nächsten Familien und Au-pairs, gut zu wählen.", pt: "Leva dois minutos e ajuda as próximas famílias e au pairs a escolher bem." },
  "Leave a review": {
    es: "Dejar una reseña", fr: "Laisser un avis",
    de: "Bewertung schreiben", pt: "Deixar uma avaliação" },
  "You can keep looking in Discover whenever you are ready.": {
    es: "Puedes seguir buscando en Descubrir cuando quieras.", fr: "Vous pouvez continuer à chercher dans Découvrir quand vous le souhaitez.",
    de: "Du kannst jederzeit unter Entdecken weitersuchen.", pt: "Você pode continuar procurando em Descobrir quando quiser." },
  "Open Discover": {
    es: "Abrir Descubrir", fr: "Ouvrir Découvrir",
    de: "Entdecken öffnen", pt: "Abrir Descobrir" },
  "Someone is interested in matching with you and is waiting for your answer.": {
    es: "Alguien quiere hacer match contigo y espera tu respuesta.", fr: "Quelqu'un aimerait matcher avec vous et attend votre réponse.",
    de: "Jemand möchte mit dir matchen und wartet auf deine Antwort.", pt: "Alguém quer dar match com você e está esperando sua resposta." },
  "{n} people are interested in matching with you and are waiting for your answer.": {
    es: "{n} personas quieren hacer match contigo y esperan tu respuesta.", fr: "{n} personnes aimeraient matcher avec vous et attendent votre réponse.",
    de: "{n} Personen möchten mit dir matchen und warten auf deine Antwort.", pt: "{n} pessoas querem dar match com você e estão esperando sua resposta." },
  "See who": {
    es: "Ver quién", fr: "Voir qui",
    de: "Ansehen, wer", pt: "Ver quem" },
  "Next step with {name}: when you agree on dates, propose a placement from your chat.": {
    es: "Siguiente paso con {name}: cuando acordéis las fechas, proponed una estancia desde vuestro chat.", fr: "Prochaine étape avec {name} : quand vous êtes d'accord sur les dates, proposez un placement depuis votre discussion.",
    de: "Nächster Schritt mit {name}: Wenn ihr euch auf Termine einigt, schlagt im Chat eine Vermittlung vor.", pt: "Próximo passo com {name}: quando combinarem as datas, proponham uma estadia pelo chat." },
  "You and {name} have been talking for a while. When you have met on a video call and agree on dates, propose a placement from your chat: PairMundo checks it against the country rules and gives you both a checklist.": {
    es: "{name} y tú lleváis un tiempo hablando. Cuando os hayáis visto en una videollamada y acordéis las fechas, proponed una estancia desde vuestro chat: PairMundo la comprueba con las normas del país y os da una lista a los dos.", fr: "Vous discutez avec {name} depuis un moment. Quand vous vous serez vus en appel vidéo et serez d'accord sur les dates, proposez un placement depuis votre discussion : PairMundo le vérifie selon les règles du pays et vous donne une liste à tous les deux.",
    de: "Du und {name} schreibt euch schon eine Weile. Wenn ihr euch per Videoanruf gesehen habt und euch auf Termine einigt, schlagt im Chat eine Vermittlung vor: PairMundo prüft sie anhand der Regeln des Landes und gibt euch beiden eine Checkliste.", pt: "Você e {name} já estão conversando há um tempo. Quando tiverem feito uma videochamada e combinado as datas, proponham uma estadia pelo chat: o PairMundo confere as regras do país e dá uma lista para os dois." },
  "Open your chat": {
    es: "Abrir tu chat", fr: "Ouvrir votre discussion",
    de: "Chat öffnen", pt: "Abrir o chat" },
  "{name} is still waiting for your answer to their placement proposal.": {
    es: "{name} sigue esperando tu respuesta a su propuesta de estancia.", fr: "{name} attend toujours votre réponse à sa proposition de placement.",
    de: "{name} wartet noch auf deine Antwort auf den Vermittlungsvorschlag.", pt: "{name} ainda está esperando sua resposta à proposta de estadia." },
  "Reminder: {name} is waiting for your answer": {
    es: "Recordatorio: {name} espera tu respuesta", fr: "Rappel : {name} attend votre réponse",
    de: "Erinnerung: {name} wartet auf deine Antwort", pt: "Lembrete: {name} está esperando sua resposta" },
  "Confirm it if it suits you, or tell them in your chat what should change. If you no longer want it, cancel it so they know.": {
    es: "Confírmala si te va bien, o dile en vuestro chat qué debería cambiar. Si ya no la quieres, cancélala para que lo sepa.", fr: "Confirmez-le s'il vous convient, ou dites dans votre discussion ce qui doit changer. Si vous n'en voulez plus, annulez-le pour que l'autre le sache.",
    de: "Bestätige sie, wenn sie passt, oder schreib im Chat, was sich ändern soll. Wenn du sie nicht mehr möchtest, sag sie ab, damit die andere Seite Bescheid weiß.", pt: "Confirme se servir para você, ou diga no chat o que deve mudar. Se não quiser mais, cancele para que a outra pessoa saiba." },
  "Your placement proposal to {name} is still waiting for an answer. A quick message in your chat often helps.": {
    es: "Tu propuesta de estancia a {name} sigue esperando respuesta. Un mensaje rápido en vuestro chat suele ayudar.", fr: "Votre proposition de placement à {name} attend toujours une réponse. Un petit message dans votre discussion aide souvent.",
    de: "Dein Vermittlungsvorschlag an {name} wartet noch auf eine Antwort. Eine kurze Nachricht im Chat hilft oft.", pt: "Sua proposta de estadia para {name} ainda está esperando resposta. Uma mensagem rápida no chat costuma ajudar." },
  "Your au pair agreement with {name} still needs your signature.": {
    es: "Tu acuerdo de au pair con {name} todavía necesita tu firma.", fr: "Votre contrat au pair avec {name} attend encore votre signature.",
    de: "Dein Au-pair-Vertrag mit {name} braucht noch deine Unterschrift.", pt: "Seu acordo de au pair com {name} ainda precisa da sua assinatura." },
  "Reminder: sign your au pair agreement": {
    es: "Recordatorio: firma tu acuerdo de au pair", fr: "Rappel : signez votre contrat au pair",
    de: "Erinnerung: Unterschreibe deinen Au-pair-Vertrag", pt: "Lembrete: assine seu acordo de au pair" },
  "It sets out the hours, days off, holiday and pocket money you agreed, so you both know where you stand. It takes a few minutes.": {
    es: "Recoge las horas, los días libres, las vacaciones y el dinero de bolsillo que acordasteis, para que los dos sepáis a qué ateneros. Lleva unos minutos.", fr: "Il fixe les heures, les jours de repos, les congés et l'argent de poche convenus, pour que vous sachiez tous les deux où vous en êtes. Cela prend quelques minutes.",
    de: "Er hält Stunden, freie Tage, Urlaub und Taschengeld fest, auf die ihr euch geeinigt habt, damit ihr beide wisst, woran ihr seid. Das dauert ein paar Minuten.", pt: "Ele registra as horas, folgas, férias e a mesada combinadas, para que os dois saibam o que esperar. Leva poucos minutos." },
  "Some steps on your placement checklist are overdue.": {
    es: "Algunos pasos de la lista de tu estancia están vencidos.", fr: "Certaines étapes de la liste de votre placement sont en retard.",
    de: "Einige Schritte auf deiner Checkliste sind überfällig.", pt: "Alguns passos da lista da sua estadia estão atrasados." },
  "Some steps on your placement checklist are due this week.": {
    es: "Algunos pasos de la lista de tu estancia vencen esta semana.", fr: "Certaines étapes de la liste de votre placement sont à faire cette semaine.",
    de: "Einige Schritte auf deiner Checkliste sind diese Woche fällig.", pt: "Alguns passos da lista da sua estadia vencem esta semana." },
  "These steps on your placement checklist need you soon:": {
    es: "Estos pasos de la lista de tu estancia te necesitan pronto:", fr: "Ces étapes de la liste de votre placement vous attendent bientôt :",
    de: "Diese Schritte auf deiner Checkliste brauchen dich bald:", pt: "Estes passos da lista da sua estadia precisam de você em breve:" },
  "Tick each one off on your placement page when it is done.": {
    es: "Márcalos en la página de tu estancia cuando estén hechos.", fr: "Cochez chacune sur la page de votre placement une fois faite.",
    de: "Hake jeden auf deiner Vermittlungsseite ab, wenn er erledigt ist.", pt: "Marque cada um na página da sua estadia quando estiver feito." },
  "Your placement with {name} starts on {date}. Once the stay has begun, mark it as started on the placement page.": {
    es: "Tu estancia con {name} empieza el {date}. Cuando haya comenzado, márcala como iniciada en la página de la estancia.", fr: "Votre placement avec {name} commence le {date}. Une fois le séjour commencé, indiquez-le comme commencé sur la page du placement.",
    de: "Deine Vermittlung mit {name} beginnt am {date}. Sobald der Aufenthalt begonnen hat, markiere sie auf der Vermittlungsseite als begonnen.", pt: "Sua estadia com {name} começa em {date}. Quando ela começar, marque como iniciada na página da estadia." },
  "Has your au pair stay started?": {
    es: "¿Ha empezado tu estancia de au pair?", fr: "Votre séjour au pair a-t-il commencé ?",
    de: "Hat dein Au-pair-Aufenthalt begonnen?", pt: "Sua estadia de au pair começou?" },
  "Open the placement": {
    es: "Abrir la estancia", fr: "Ouvrir le placement",
    de: "Vermittlung öffnen", pt: "Abrir a estadia" },
  "Your placement with {name} ended on {date}. Mark it as completed on the placement page, then leave each other a review.": {
    es: "Tu estancia con {name} terminó el {date}. Márcala como completada en la página de la estancia y dejaos una reseña.", fr: "Votre placement avec {name} s'est terminé le {date}. Indiquez-le comme terminé sur la page du placement, puis laissez-vous un avis.",
    de: "Deine Vermittlung mit {name} endete am {date}. Markiere sie auf der Vermittlungsseite als abgeschlossen und bewertet euch dann gegenseitig.", pt: "Sua estadia com {name} terminou em {date}. Marque como concluída na página da estadia e depois deixem uma avaliação um para o outro." },
  "Did your au pair stay end?": {
    es: "¿Ha terminado tu estancia de au pair?", fr: "Votre séjour au pair est-il terminé ?",
    de: "Ist dein Au-pair-Aufenthalt zu Ende?", pt: "Sua estadia de au pair terminou?" },
  "You haven't reviewed {name} yet. Your review helps other families and au pairs choose well.": {
    es: "Todavía no has valorado a {name}. Tu reseña ayuda a otras familias y au pairs a elegir bien.", fr: "Vous n'avez pas encore laissé d'avis sur {name}. Votre avis aide d'autres familles et au pairs à bien choisir.",
    de: "Du hast {name} noch nicht bewertet. Deine Bewertung hilft anderen Familien und Au-pairs, gut zu wählen.", pt: "Você ainda não avaliou {name}. Sua avaliação ajuda outras famílias e au pairs a escolher bem." },
  "Leave a review for {name}": {
    es: "Deja una reseña para {name}", fr: "Laissez un avis sur {name}",
    de: "Bewerte {name}", pt: "Deixe uma avaliação para {name}" }
};

// Swedish lives in its own file, keyed by the same English text.
const SV = JSON.parse(readFileSync(new URL('./locales/sv.json', import.meta.url), 'utf8'));
for (const [en, sv] of Object.entries(SV)) if (DICT[en]) DICT[en].sv = sv;

/** Translate English text into lang, filling {placeholders} from vars. */
export function t(lang, text, vars = {}) {
  const s = DICT[text]?.[lang] || text;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/** A country's name in lang, e.g. countryName('de', 'US') is "Vereinigte Staaten". */
export function countryName(lang, code, fallback = code) {
  if (!lang || lang === 'en' || !code) return fallback;
  try { return new Intl.DisplayNames([lang], { type: 'region' }).of(code) || fallback; } catch { return fallback; }
}
/** A language's name in lang ("en" in German is "Englisch"). */
export function languageName(lang, code) {
  try { return new Intl.DisplayNames([lang || 'en'], { type: 'language' }).of(code) || code; } catch { return code; }
}
