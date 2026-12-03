import { b, lista, movil, nota, pantalla, pasos, recorte, tabla, ui } from '../piezas.mjs';

/** Chapters about everyday use for any member of staff. Used by all three guides. */
export const capitulosTrabajador = [
  {
    id: 'entrar',
    title: 'Signing in and installing the app',
    lead: 'HR-Core opens in the browser and installs on your phone like any other app, without going through an app store.',
    html: `
<h3>Signing in for the first time</h3>
<p>Your company adds you with your email address. You will receive an <strong>invitation</strong> with a link that is valid for seven days: open it, choose your password and you are in. From then on you always sign in with your email and password at the address your company gave you.</p>
${lista(
  `If you forget your password, tap «${ui('¿Has olvidado tu contraseña?')}» on the sign-in screen: you will receive a link that expires after one hour.`,
  'Your session stays open on your phone: you do not have to type your password every day.',
)}
${nota(`The public demo has no sign-up or invitations: you sign in with one click by choosing a profile. <strong>Luis Peña Gómez</strong> is an employee account. The data is fictitious and is reset every night.`, 'demo')}
${movil(['m-acceso', 'The demo sign-in: one click per profile'], ['m-inicio', 'Home: your day at a glance'], ['m-mas', `«${ui('Más')}»: everything else`])}

<h3>Installing it on your phone</h3>
<p>Once installed, the app opens full screen from its icon, works offline and can send you notifications.</p>
<h4>On Android (Chrome)</h4>
${pasos('Open the HR-Core address in Chrome and sign in.', `Tap the ⋮ menu and choose ${b('Install app')} (or ${b('Add to Home screen')}).`, 'Confirm. The HR-Core icon appears with your other apps.')}
<h4>On iPhone (Safari)</h4>
${pasos('Open the HR-Core address in Safari and sign in.', `Tap the ${b('Share')} button and choose ${b('Add to Home Screen')}.`, `Tap ${b('Add')}. Open the app from the new icon.`)}
${nota('On iPhone, push notifications only work with the app installed on the home screen. Install it before turning them on.', 'ojo')}

<h3>Finding your way around</h3>
<p>On your phone, the bottom bar has what you use every day: <strong>${ui('Inicio')}</strong>, <strong>${ui('Horario')}</strong>, <strong>${ui('Fichar')}</strong> (the button in the middle), <strong>${ui('Gastos')}</strong> and <strong>${ui('Más')}</strong>, where you will find ${ui('Ausencias')}, ${ui('Documentos')}, ${ui('Informes')}, ${ui('Ubicaciones')} and ${ui('Ajustes')}. On a computer, the same menu appears on the left.</p>
<p>The bell at the top gathers your <strong>notifications</strong>: published shifts, documents to sign, replies to your requests and reviewed expenses.</p>
${movil(['m-avisos', 'Notifications, under the bell'])}
`,
  },
  {
    id: 'fichar',
    title: 'Clocking in and out',
    lead: 'One button to start, another to stop. The app records the time and, if your company uses it, the place you clock in from.',
    html: `
<h3>Clocking in with your phone's GPS</h3>
${pasos(
  `Tap ${b(ui('Fichar'))} in the bottom bar. The first time you will see the notice «${ui('Antes de fichar con ubicación')}»: read it and tap ${b(ui('Entendido'))}.`,
  'Your browser will ask for permission to use your location. Allow it.',
  `At the top you will see where you are: «You're at…» if you are inside a workplace, or «${ui('Fuera de perímetro')}» with the distance remaining.`,
  `Tap ${b(ui('Iniciar jornada'))}. The timer starts running.`,
)}
${movil(['m-aviso-ubicacion', 'The privacy notice, the first time'], ['m-fichar-listo', 'Ready to start, on site'], ['m-fichar-trabajando', 'Workday in progress'])}
${nota('The app <strong>only reads your position at the moment you clock in or out</strong>: when you start, pause and finish. There is no continuous tracking and your route is never stored. If you do not allow location access you can still clock in; the entry is flagged for your manager to review.')}

<h3>Breaks and finishing your workday</h3>
${lista(
  `${b(ui('Pausa'))} offers three options: <strong>${ui('Comida')}</strong> and <strong>${ui('Descanso')}</strong>, which do not count as time worked, and <strong>${ui('Desplazamiento')}</strong>, for travel between sites or clients, which is counted separately.`,
  `${b(ui('Reanudar'))} ends the break and you are back at work.`,
  `${b(ui('Finalizar'))} asks for confirmation, shows the summary of the day and records the time and place you clocked out.`,
)}
${movil(['m-fichar-pausa', 'Choosing the type of break'], ['m-fichar-en-pausa', 'On a break'], ['m-fichar-finalizar', 'Confirming the end of the workday'])}

<h3>Leaving a handover note</h3>
<p>Before you finish you can write down what the next person needs to know: what is still pending, a safety warning, where the keys are.</p>
${pasos(
  `Tap ${b(ui('Finalizar'))}. In the confirmation, write in <strong>${ui('Nota de relevo')}</strong>. It is optional: if you leave it blank, nothing is sent.`,
  `Under <strong>${ui('¿Para quién?')}</strong> choose ${b(ui('Quien entre en el siguiente turno'))} or the name of someone in the company.`,
  `Tap ${b(ui('Finalizar jornada'))}. The note is saved with your clock-out.`,
)}
${lista(
  '<strong>For the next shift:</strong> it goes to the first person who starts their workday after you at the same site or workplace, and only to them. If nobody clocks in within three days, the note expires.',
  '<strong>For a specific person:</strong> only they see it, and it waits for as long as it takes until they start their workday.',
)}
<p>Whoever receives it sees it as soon as they tap ${b(ui('Iniciar jornada'))}, at the top of the clock screen and on the home screen, and it stays there until they tap ${b(ui('Entendido'))}. Under <strong>${ui('Notas que has dejado')}</strong>, at the bottom of the clock screen, you can check whether your note is still waiting, has been delivered and has been read.</p>
${movil(['m-relevo-escribir', 'Writing the note when finishing'], ['m-relevo-recibida', 'How the next person receives it'], ['m-relevo-enviada', 'Knowing whether it has been read'])}
${nota('The note also works without signal: it is saved on the phone with the clock-out and sent when the connection returns.', 'truco')}

<h3>Clocking in with the QR poster</h3>
<p>In basements, warehouses or areas without GPS coverage, your company can put up a <strong>poster with a QR code</strong> for that workplace at the entrance.</p>
${pasos(
  `On the clock screen, tap ${b(ui('Escanear QR'))} and allow access to the camera.`,
  'Point it at the code on the poster. You will see the name of the workplace.',
  `Tap ${b(ui('Iniciar jornada'))} (or ${b(ui('Finalizar'))} when leaving). The clock-in counts as presence at that workplace even without GPS.`,
)}
<p>If your company replaces the poster, the old code stops working: always use the one on the wall.</p>

<h3>Clocking in at the kiosk</h3>
<p>Some workplaces have a <strong>tablet at the entrance</strong> for people who do not carry a company phone or prefer not to use their own.</p>
${pasos(
  `Find your name on the «${ui('¿Quién eres?')}» screen and tap it, or tap ${b(ui('Usar mi tarjeta'))} and show the camera the card your company gave you.`,
  `Type your <strong>PIN</strong> and confirm.`,
  `Tap ${b('Clock in')}, ${b(ui('Pausa'))} or ${b('Clock out')}. The tablet confirms and returns to the start screen by itself.`,
)}
${pantalla('k-quien-eres', 'The kiosk: everyone finds their own name', 'tablet')}
${pantalla('k-pin', 'Then the personal PIN', 'tablet')}
<p>You choose your PIN under <strong>${ui('Ajustes')} › ${ui('PIN del quiosco')}</strong> (chapter {{cap:ajustes}}). Nobody else knows it, not even your company.</p>

<h3>Clocking in offline</h3>
<p>If you lose signal, <strong>clock in as usual</strong>. At the top you will see a strip telling you that you are offline and that the clock-in is saved on your phone. The app stores the real time of each clock-in and sends it automatically as soon as the connection returns; you do not need to do anything.</p>
${movil(['m-fichar-sin-conexion', 'No signal: the clock-in is saved on the phone'])}
${nota('You can also save expenses offline. Do not sign out until you are back online, so that everything pending is sent.', 'truco')}

<h3>The photo when clocking in</h3>
<p>If your company has turned it on, the app will ask for a <strong>photo when you start and when you finish</strong>. You can also add one yourself with ${b(ui('Añadir foto'))}, for example to record the state of the site.</p>
<p>Can't take it? Say so in the photo step: you still clock in and the entry is marked «no photo». Photos are deleted after the period your company sets; the record of hours is kept.</p>
`,
  },
  {
    id: 'corregir',
    title: 'Reviewing and correcting your workdays',
    lead: 'Everything you clock is visible to you. If something is wrong, you correct it and your manager approves it.',
    html: `
<h3>Your recent days</h3>
<p>Below the clock button is the list of your <strong>recent days</strong>. Tap a day to see its work segments, breaks and travel, with the workplace where you clocked in and whether there was a photo. A warning triangle means a clock-in was made outside the perimeter or without location.</p>
${movil(['m-jornada-detalle', 'The detail of a day'], ['m-jornada-corregir', 'Correcting a workday'], ['m-jornada-manual', 'Adding a workday by hand'])}

<h3>Correcting a workday</h3>
${pasos(
  `Open the day and tap ${b(ui('Corregir'))}.`,
  'Change the start or end time, add or remove breaks and, if needed, the workplace.',
  `Write the <strong>reason</strong> (required) and tap ${b(ui('Enviar para validar'))}.`,
)}
<p>The workday is labelled <strong>${ui('Corrección pendiente')}</strong> until your manager approves or rejects it; you will receive a notification with the answer. Meanwhile, the original version is kept.</p>

<h3>Adding a workday you did not clock</h3>
<p>If you forgot to clock in one day, tap ${b(ui('Añadir jornada'))}, enter the date, times, breaks and reason, and send it. Like corrections, it needs your manager's approval before it counts.</p>
${nota('Every change is stored in the workday\'s <strong>history</strong>, with who made it, when and why. That is what working-time record rules require, and it protects you if there is ever a disagreement.')}
`,
  },
  {
    id: 'horario',
    title: 'Schedule, time off and holidays',
    lead: 'Your published shifts, your hours bank and everything you need to request days off.',
    html: `
<h3>Your schedule</h3>
<p>Under <strong>${ui('Horario')}</strong> you see the shifts your company has published for you: start and end time, planned break, workplace and, if there is one, a note from your manager. You can move by week or by month. When a shift is published or changed, you receive a notification.</p>
<p>At the top is your <strong>hours bank</strong>: the hours worked compared with the hours planned, split into regular, overtime, night and travel hours.</p>
${movil(['m-horario', 'Schedule and hours bank'], ['m-ausencias', 'Time off: balance and requests'], ['m-ausencia-pedir', 'Requesting time off'])}

<h3>Requesting holidays or other time off</h3>
${pasos(
  `Go to <strong>${ui('Más')} › ${ui('Ausencias')}</strong> and tap ${b(ui('Pedir ausencia'))}.`,
  'Choose the <strong>type</strong>: holidays, personal days, sick leave, paid leave, unpaid leave or other.',
  `Enter the dates. For a morning or an afternoon, turn on «${ui('Medio día')}».`,
  `Add a comment or a <strong>supporting document</strong> if needed and tap ${b(ui('Enviar solicitud'))}.`,
)}
<p>Before sending, the app tells you how many days the request uses and how many you will have left. Weekends and public holidays in your calendar are not deducted.</p>
${lista(
  'Your manager approves or rejects it, and you receive a notification.',
  `While it is pending you can withdraw it with ${b('Cancel')}.`,
  'At the top you always see your holiday balance for the year: total days, days taken and days awaiting approval.',
  'At the bottom of the page are the <strong>upcoming public holidays</strong> for your workplace.',
)}

<h3>Swapping a shift with a colleague</h3>
<p>If you can't work a shift, you can ask a colleague to take it or to swap it for one of theirs.</p>
${pasos(
  'In <strong>Schedule</strong>, tap the shift you want to change (it must be published and not started yet).',
  'Choose the <strong>colleague</strong>. The list tells you who already works at that time.',
  'Choose what you propose: <strong>give them the shift</strong> or <strong>swap it for one of theirs</strong> that week or the next.',
  `Add a message if you like and tap ${b(ui('Enviar propuesta'))}.`,
)}
${movil(['m-cambio-turno', 'Proposing a swap'], ['m-cambios', 'Your shift swaps and their status'])}
<p>Your colleague gets a notification and <strong>accepts</strong> or declines. Then <strong>your manager approves it</strong>, and both schedules update by themselves. While it is pending you can withdraw it with ${b(ui('Retirar'))}. If the shift changes or starts in the meantime, the proposal is no longer valid.</p>

<h3>When you can't work</h3>
<p>In <strong>Schedule › ${ui('Cuándo no puedo')}</strong> you mark the days, or the hours of a day, when you are not available: a class, an appointment… Tap ${b(ui('Marcar'))}, choose the day and, if it is not the whole day, from and to what time. Your manager will see it on the rota while planning.</p>
${movil(['m-disponibilidad', "Marking when you can't work"], ['m-disponibilidad-lista', 'What you have marked'])}
${nota('Marking that you can\'t work is not a time-off request: it is a heads-up for whoever plans the rota. For holidays, leave or sick leave, request time off.')}

<h3>Your schedule in your phone calendar</h3>
<p>In <strong>Settings › ${ui('Calendario')}</strong> tap ${b(ui('Activar el calendario'))} and then your calendar's button: <strong>Google Calendar</strong>, <strong>Outlook</strong> or <strong>${ui('iPhone, iPad o Mac')}</strong>. Your published shifts and your time off will appear there and update by themselves. For other calendars, copy the address and paste it under "Add calendar from URL".</p>
${recorte('m-ajustes-calendario', 'The calendar, in Settings', 'estrecho')}
${nota('It cannot be turned on in the demo: the test accounts are shared by everyone.', 'demo')}
${nota('The address is private: anyone with it can see your shifts and time off. If you think someone has seen it, tap "Generate a new address" and the old one stops working.', 'ojo')}
`,
  },
  {
    id: 'gastos',
    title: 'Expenses and receipts',
    lead: 'Take a photo of the receipt on the spot and stop keeping it in your wallet.',
    html: `
<h3>Recording an expense</h3>
${pasos(
  `Go to <strong>${ui('Gastos')}</strong> and tap ${b(ui('Añadir gasto'))}.`,
  'Take a photo of the receipt. The app reads it and suggests the <strong>amount</strong>, the <strong>VAT</strong>, the <strong>date</strong> and the <strong>shop</strong>: check them and fix anything that is wrong.',
  'Choose the <strong>category</strong>: meals, fuel, tolls or parking, accommodation, materials, mileage or other, plus any your company has added.',
  'Say how you paid: out of your own pocket (it will be reimbursed) or with a company card.',
  'If you like, link it to a site or workplace, and save it.',
)}
${nota('The receipt is read on your company\'s own server: the photo is not sent to any outside service. Anything that cannot be read clearly is left blank for you to fill in; with crumpled or badly lit receipts, always check the amount.', 'truco')}
<p>No receipt? Use ${b(ui('Sin ticket'))} and fill in the details by hand. For <strong>mileage</strong> you only enter the kilometres: the amount is calculated with your company's rate per kilometre.</p>
${movil(['m-gastos', 'Your expenses for the month'], ['m-gasto-nuevo', 'A new expense'], ['m-gasto-rechazado', 'A rejected expense, with the reason'])}

<h3>What happens next</h3>
${tabla(
  ['Status', 'What it means'],
  [
    [ui('Pendiente'), 'You have sent it and your manager has not reviewed it yet.'],
    [ui('Aprobado'), 'It has been accepted. If you paid it yourself, it is awaiting reimbursement.'],
    [ui('Rechazado'), `It was not accepted. You will see the reason and can use ${b(ui('Corregir y reenviar'))}.`],
    [ui('Pagado'), 'Your company has paid it back to you.'],
  ],
)}
<p>At the top you have the total <strong>to be reimbursed</strong>: what you paid yourself that has been approved and is waiting to be paid back.</p>
`,
  },
  {
    id: 'documentos',
    title: 'Documents, signatures and payslips',
    lead: 'Contracts, health and safety, notices and payslips arrive in the app, and you sign them with your finger.',
    html: `
<h3>What you receive</h3>
<p>Under <strong>${ui('Más')} › ${ui('Documentos')}</strong>, the <strong>${ui('Recibidos')}</strong> tab shows everything your company has sent you. Each document has a status:</p>
${tabla(
  ['Status', 'What you need to do'],
  [
    [ui('Firma pendiente'), 'Open it, read it and sign it.'],
    [ui('Por leer'), `Open it and tap ${b(ui('He leído el documento'))}.`],
    [`${ui('Leído')} · ${ui('Firmado')}`, 'Nothing. It stays stored so you can check or download it whenever you want.'],
  ],
)}
<p>If the document has a <strong>deadline</strong>, you will see it in the list and receive reminders before it is due.</p>
${movil(['m-documentos', 'Documents received'], ['m-documento-por-firmar', 'Reading before signing'], ['m-documento-firma', 'Signing with your finger'])}

<h3>Signing a document</h3>
${pasos(
  'Open the document and read it all.',
  `Tap ${b(ui('Firmar documento'))}.`,
  'Draw your signature with your finger in the box. If you are not happy with it, clear it and try again.',
  `Tap ${b(ui('Firmar'))}.`,
)}
<p>The app produces the signed PDF and adds a <strong>certificate page</strong> with your name and ID number, the date and time, and the document's digital fingerprint, which lets anyone check it has not been changed afterwards. You can download both the original and the signed copy.</p>
${nota('To sign you need your <strong>ID number</strong> in your profile (Settings › Profile). If it is missing, the app will ask for it before you sign.', 'ojo')}

<h3>Payslips</h3>
<p>Your payslip arrives every month as one more document, of the «Payslip» type. Only you can see it. Open it to read it or tap ${b(ui('Descargar'))} to save it.</p>
${movil(['m-nomina', 'This month\'s payslip'])}

<h3>Monthly timesheet</h3>
<p>If your company has turned it on, every month you receive the <strong>record of your working hours for the previous month</strong> to review and sign. If something is wrong, correct the workday first (chapter {{cap:corregir}}) and let your manager know.</p>

<h3>Sending a supporting document</h3>
<p>With the ${b(ui('Justificante'))} button you send a document to your company yourself: a medical certificate, proof of attendance… You will then find it in the <strong>${ui('Enviados')}</strong> tab.</p>
`,
  },
  {
    id: 'formacion',
    title: 'Training and certificates',
    lead: 'Your medical check-up, your health and safety courses and your licences, and when they expire.',
    html: `
<p>In <strong>${ui('Formación')}</strong> (on your phone, under <strong>${ui('Más')}</strong>) you see what the company has on record for you: medical check-ups, health and safety training, machinery or driving licences… Each with its expiry date and status.</p>
${tabla(
  ['Status', 'What it means'],
  [
    [ui('Al día'), 'Valid.'],
    [ui('Caduca pronto'), 'Expires in 30 days or less: time to renew it.'],
    [ui('Caducado'), 'No longer valid. Talk to your manager.'],
    [ui('Sin caducidad'), 'It does not expire.'],
  ],
)}
${movil(['m-formacion', 'Your training and certificates'])}
<p>You get a reminder <strong>30 days</strong> before it expires, another <strong>7 days</strong> before and another on the day; so does your manager. If there is proof attached, open it with ${b(ui('Justificante'))}.</p>
${nota('The company records them. If you have renewed a course or a licence, give the proof to your manager so they can update it.')}
`,
  },
  {
    id: 'canal',
    title: 'Whistleblowing channel',
    lead: 'To report wrongdoing confidentially, also anonymously.',
    html: `
<p>If your company has turned it on, you find it in the menu as <strong>${ui('Canal de denuncias')}</strong> (on your phone, under <strong>${ui('Más')}</strong>). It is a separate page that <strong>does not use your session</strong>: what you send is not linked to your account. It can also be opened without an account, from the address the company publishes.</p>
${movil(['m-canal', 'The channel and its guarantees'], ['m-canal-enviar', 'Sending a report'], ['m-canal-consultar', 'Checking with your code'])}
<h3>Sending a report</h3>
${pasos(
  'Choose <strong>what it is about</strong>: harassment, fraud, health and safety, discrimination, data protection, environment or other wrongdoing.',
  'Explain <strong>what happened</strong> in as much detail as you can: what, when, where and who.',
  'Leave it <strong>anonymous</strong>, or untick the box and give your name and how to contact you.',
  `Tap ${b(ui('Enviar comunicación'))}.`,
)}
<p>When you send it you get a <strong>tracking code</strong>. Save it: it is not shown again and cannot be recovered. With it, under ${b(ui('Consultar con mi código'))}, you see the status and deadlines, read what the person in charge replies and add information, without identifying yourself.</p>
${lista(
  'You will get an <strong>acknowledgement within 7 days</strong> and a <strong>response within 3 months</strong> at most.',
  'Only the person in charge of the channel appointed by the company reads the reports.',
  'Your IP, browser and account are not stored.',
  'The law forbids any retaliation against anyone reporting in good faith. You can also contact the Independent Whistleblower Protection Authority.',
)}
${nota('In the demo the channel does not accept new reports, because anyone could read them.', 'demo')}
`,
  },
  {
    id: 'ajustes',
    title: 'Your settings, your privacy and your data',
    lead: 'Your kiosk PIN, how you want to be notified and control over your information.',
    html: `
<p>Everything is under <strong>${ui('Más')} › ${ui('Ajustes')}</strong>.</p>
<h3>Profile and appearance</h3>
<p>Under <strong>Profile</strong> you keep your name, your ID number (needed to sign and for official reports) and your phone number. Under <strong>${ui('Apariencia')}</strong> you choose the language and the theme: automatic, light, dark or <strong>Sun</strong>, with maximum contrast for reading the screen outdoors.</p>
${movil(['m-ajustes', 'Settings: your profile'])}

<h3>Kiosk PIN</h3>
<p>To clock in on the company tablet you need a PIN of <strong>4 to 6 digits</strong>. Type it twice and tap ${b(ui('Guardar PIN'))}. You can change it whenever you like; if you forget it, ask an administrator to clear it and choose a new one.</p>
${recorte('m-ajustes-pin', 'Your PIN is personal: nobody else knows it, not even your company', 'estrecho')}

<h3>Push notifications on your phone</h3>
<p>Under <strong>${ui('Notificaciones')}</strong> you turn on push notifications on each device: published schedule, reviewed expenses and workdays, documents to sign. The browser will ask for permission the first time.</p>

<h3>Email notifications</h3>
<p>Under <strong>Email notifications</strong> you decide what you also want in your inbox, by group: documents, replies to your requests, schedule changes and working-time alerts. Untick what you do not need; in-app notifications keep arriving.</p>
${nota('The demo does not send email, so this section does not appear there. In a real installation you will find it in Settings, below Notifications.', 'demo')}
<p>If your company has set <strong>right-to-disconnect hours</strong>, you will not get notifications on your phone outside working hours: they wait for you in the app.</p>

<h3>Two-factor authentication</h3>
<p>In <strong>${ui('Seguridad')}</strong> you can add a second step when signing in: besides your password, a 6-digit code from an app such as Google Authenticator, Microsoft Authenticator or Aegis.</p>
${pasos(
  `Tap ${b(ui('Activar el doble factor'))} and scan the QR code with the app (or type the key shown below it).`,
  `Enter the 6-digit code the app shows and tap ${b(ui('Confirmar y activar'))}.`,
  'Save the <strong>10 recovery codes</strong>: each one works once to sign in if you lose your phone.',
)}
${recorte('m-ajustes-seguridad', 'Two-factor authentication, in Settings', 'estrecho')}
<p>Your company can require it for admins and managers. If you lose your phone and your codes, an admin can remove it.</p>
${nota('It cannot be turned on in the demo: the test accounts are shared by everyone.', 'demo')}

<h3>Password and sessions</h3>
<p>Change your password under <strong>Password</strong>. Under <strong>${ui('Sesiones abiertas')}</strong> you see the devices where your account is signed in; if you do not recognise one, sign it out from there.</p>

<h3>Privacy and my data</h3>
${recorte('m-ajustes-privacidad', 'Your data is yours: download it whenever you like', 'estrecho')}
${lista(
  `${b(ui('Descargar'))} creates a ZIP file with your profile, clock-ins, expenses, documents and photos.`,
  'The <strong>Privacy</strong>, <strong>Legal notice</strong> and <strong>Cookies</strong> links explain what data is processed, why and for how long.',
  '<strong>Deleting your account</strong> removes your access and your personal data. Your working-time record is kept for four years, as the law requires, and only the company you worked for can see it.',
)}
<h4>What your company sees of your location</h4>
${lista(
  'Only the position at each clock-in, to check attendance at the workplace.',
  'Never your route or your position outside those moments.',
  `Under <strong>${ui('Ubicaciones')}</strong> you can see the workplaces and the radius that counts as «inside».`,
)}
${movil(['m-ubicaciones', 'Workplaces and their perimeter'])}
`,
  },
];
