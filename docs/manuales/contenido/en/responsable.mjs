import { b, lista, movil, nota, pantalla, pasos, recorte, tabla, ui } from '../piezas.mjs';

/** Management chapters: team managers and administrators. */
export const capitulosGestion = [
  {
    id: 'perfiles',
    title: 'Roles and the team dashboard',
    lead: 'Who can do what, and the screen that shows everything that is pending.',
    html: `
<h3>The four roles</h3>
${tabla(
  ['Role', 'What they can do'],
  [
    ['Employee', 'Clocks in, sends expenses, requests time off and receives and signs documents.'],
    ['Manager', 'Also plans shifts and approves workdays, time off and expenses for their people. With departments assigned, they only see and manage those people; with none, the whole company.'],
    ['Admin', 'Also manages the company: team, locations, kiosks, documents, payslips, reports, cost per site and settings.'],
    ['Inspector', 'Can only view records and reports. Intended for the Labour Inspectorate or staff representatives.'],
  ],
)}
${nota('In the demo, <strong>Elena Martín Soler</strong> is an admin and <strong>Javier Ortega Ruiz</strong> is a manager (site manager). Sign in with each profile to see the differences. Managers and admins also clock in and send expenses like anyone else: the first part of this guide explains how.', 'demo')}

<h3>Your team now</h3>
<p>The <strong>${ui('Inicio')}</strong> screen adds a team block: how many people are clocked in, the workdays, expenses and time off waiting for your approval, unread or unsigned documents, who is off today and open alerts. Each card takes you to its section.</p>
${pantalla('d-inicio', 'Admin home: everything pending at a glance')}
<p>Everything works the same on a phone: the management sections are under <strong>${ui('Más')}</strong>.</p>
${movil(['m-responsable-inicio', 'The dashboard on a phone'], ['m-responsable-mas', `Management sections, under «${ui('Más')}»`], ['m-responsable-pendientes', 'Approving from a phone'])}
`,
  },
  {
    id: 'validar',
    title: 'Approving workdays',
    lead: `The ${ui('Fichajes')} section gathers what the team has clocked, what is waiting for your approval and the hours bank.`,
    html: `
<h3>${ui('Equipo')}: day to day</h3>
<p>The <strong>${ui('Equipo')}</strong> tab shows each person's workday, day by day: start, end, hours and location warnings. Tap a workday to see the detail of its segments, with the workplace, address, photos and history of changes.</p>
${pantalla('d-fichajes-equipo', `${ui('Fichajes')} › ${ui('Equipo')}`)}
${pantalla('d-fichajes-detalle', 'The detail of a workday, with its segments and locations')}

<h3>Pending: approve or reject</h3>
<p>Workdays that someone has added by hand or corrected <strong>do not count until they are approved</strong>. They appear in the <strong>Pending</strong> tab, with the number shown in the menu.</p>
${lista(
  'A <strong>manual workday</strong> shows the hours declared and the reason.',
  'A <strong>correction</strong> shows before and after, so you can compare at a glance.',
  `${b(ui('Aprobar'))} accepts it. ${b(ui('Rechazar'))} asks for a reason, which is sent to the person; for a correction, the workday goes back to its previous version.`,
)}
${pantalla('d-fichajes-pendientes', `${ui('Fichajes')} › Pending: a manual workday and a correction`)}
${nota('Official reports only include approved workdays. It is a good idea to clear the pending tray before closing the month.', 'ojo')}

<h3>${ui('Horas')}: the team's hours bank</h3>
<p>The <strong>${ui('Horas')}</strong> tab compares, per person and month, planned and worked hours, and splits them into regular, overtime, night and travel hours.</p>
${pantalla('d-fichajes-horas', `${ui('Fichajes')} › ${ui('Horas')}`)}
`,
  },
  {
    id: 'cuadrante',
    title: 'Rota and rotating shifts',
    lead: 'Plan the week or the month, repeat what works and publish when it is ready.',
    html: `
<h3>The rota</h3>
<p>Under <strong>${ui('Horario')} › ${ui('Cuadrante')}</strong> each row is a person and each column a day. Shifts are created as <strong>drafts</strong>: the team does not see them until you publish them.</p>
${pantalla('d-cuadrante', 'The week\'s rota')}
${pasos(
  'Tap the cell for a person and a day to add a shift.',
  'Enter the start, end, planned break and workplace. You can leave a note for the person.',
  'You can repeat the same shift on other days of the week in one go.',
  `When the rota is ready, tap ${b('Publish N drafts')} (N is the number of drafts). Each person receives a notification with their shifts.`,
)}
${pantalla('d-turno-nuevo', 'A new shift, with a note for the person')}
${lista(
  `${b(ui('Copiar semana anterior'))} brings in last week's shifts as drafts.`,
  `The <strong>${ui('Mes')}</strong> view shows the whole month so you can spot gaps.`,
  'Approved time off and public holidays appear on the rota, so you do not plan on top of them.',
)}
${pantalla('d-cuadrante-mes', 'The month view')}

<h3>Rotating shifts</h3>
<p>For cycles that repeat (morning, afternoon, day off…) you do not need to create shifts one by one.</p>
${pasos(
  `Tap ${b(ui('Turnos rotativos'))}. Choose a pattern or create one: the sequence of working days, with their times, and days off.`,
  `Tap ${b(ui('Aplicar'))} and select the people.`,
  'Enter the <strong>first day of the cycle</strong> and how many <strong>weeks</strong> you want to generate.',
  `With the <strong>${ui('Desfase entre personas (días)')}</strong> you stagger the team: with 0 everyone follows the same pattern; with 1, each person is one day ahead of the previous one.`,
  'Create the shifts as drafts, check them on the rota and publish them as usual.',
)}
${pantalla('d-rotativos-aplicar', 'Applying a rotating pattern to several people')}

<h3>Shift swaps and availability</h3>
<p>Anyone can ask a colleague to take their shift or swap it (chapter {{cap:horario}}). When the colleague accepts, the swap appears at the top of the rota for you to approve:</p>
${pantalla('d-cambios-aprobar', 'Shift swaps awaiting your approval')}
${lista(
  `${b(ui('Aprobar'))}: the shifts change owner and the rota updates by itself. Both people are notified.`,
  `${b(ui('No aprobar'))}: nothing changes and they are notified.`,
  'Before applying it, HR-Core checks that the shifts have not changed and that nobody ends up with two shifts at once. If not, the swap is marked as no longer possible.',
  'It is approved by someone who manages both people, never by someone taking part in the swap.',
)}
<p>When someone marks that they are <strong>not available</strong> on a day or for some hours, you will see it in their cell on the rota ("Unavailable · 16:00–20:00"). If you assign them a shift on top, the form warns you but does not stop you: it is your call.</p>
`,
  },
  {
    id: 'ausencias-gestion',
    title: 'Time off, public holidays and calendar',
    lead: 'The team\'s requests, who is off each day and the working calendar for each workplace.',
    html: `
<h3>Approving requests</h3>
<p>Under <strong>${ui('Ausencias')} › ${ui('Por aprobar')}</strong> are the pending requests, with the type, dates, days used and supporting document if there is one. Tap ${b(ui('Aprobar'))} or ${b(ui('Rechazar'))}; the person gets the answer straight away.</p>
<p>If the person already had shifts on those days, the app warns you and offers to <strong>remove them on approval</strong>, so the rota is not left with impossible shifts.</p>
${pantalla('d-ausencias-aprobar', 'A holiday request that overlaps published shifts')}

<h3>The team calendar</h3>
<p>The <strong>${ui('Calendario')}</strong> tab shows the month with everyone's time off by colour, so you can see overlaps at a glance before approving. Your own requests are in their own tab.</p>
${pantalla('d-ausencias-calendario', `${ui('Ausencias')} › ${ui('Calendario')}`)}

<h3>Working calendar and public holidays <small>(Admin)</small></h3>
<p>Under <strong>${ui('Empresa')} › ${ui('Calendario laboral y vacaciones')}</strong> you set the region, the number of holiday days per year and whether they are counted in working or calendar days. A specific person's allowance is changed in their profile (chapter {{cap:equipo}}).</p>
${recorte('d-empresa-calendario', ui('Calendario laboral y vacaciones'))}
<p>Under <strong>${ui('Festivos')}</strong>, ${b('Import the official public holidays')} loads the year's national and regional holidays. <strong>Local</strong> holidays are added by hand and can be assigned to a specific location, because every town has its own. Public holidays do not count as planned hours on the rota or as holiday days.</p>
${recorte('d-empresa-festivos', 'National, regional and local holidays by workplace')}
`,
  },
  {
    id: 'alertas',
    title: 'Working-time alerts',
    lead: 'HR-Core keeps an eye on legal limits and warns you in time, before an oversight becomes a breach.',
    html: `
<p>The <strong>${ui('Alertas')}</strong> section lists open alerts; another tab includes the resolved ones. Each alert shows the person, the day, the specific figure and its legal basis in Spanish law.</p>
${tabla(
  ['Alert', 'When it is raised'],
  [
    ['Missed clock-in', 'They had a shift and, after the grace minutes, have not clocked in.'],
    ['Workday open too long', 'It has been open for many hours: they probably forgot to clock out.'],
    ['Less than 12 h rest', 'There are not 12 hours between the end of one workday and the start of the next.'],
    ['More than 9 regular hours', 'The workday exceeds 9 regular hours of actual work.'],
    ['Overtime at 70 %', 'They have used 70 % of the annual overtime limit.'],
    ['Overtime limit reached', 'They have reached the annual limit (80 hours, unless the company sets another).'],
  ],
)}
${pantalla('d-alertas', 'Open alerts')}
<p>Once you have spoken to the person or corrected the workday, tap ${b(ui('Resolver'))}. The alert stays in the history.</p>
<h3>Setting them up <small>(Admin)</small></h3>
<p>Under <strong>${ui('Empresa')} › ${ui('Alertas de jornada')}</strong> you turn them on or off and adjust the thresholds: after how many minutes to warn about a missed clock-in, after how many hours about an open workday, and the annual overtime limit.</p>
${recorte('d-empresa-alertas', 'Alert thresholds')}
${nota('Alerts also arrive as notifications and, if you wish, by email: straight away or in a daily summary at 08:00. Each manager chooses this in Settings › Email notifications.')}
`,
  },
  {
    id: 'gastos-gestion',
    title: 'Expenses and reimbursement',
    lead: 'Reviewing receipts, paying back what people advanced and adapting categories to your company.',
    html: `
<h3>${ui('Por aprobar')}</h3>
<p>Under <strong>${ui('Gastos')} › ${ui('Por aprobar')}</strong> are the team's pending expenses. Open one to see the receipt, amount, VAT, category, payment method and the site it is charged to. ${b(ui('Aprobar'))} accepts it; ${b(ui('Rechazar'))} asks for a reason, and the person can fix it and send it again.</p>
${pantalla('d-gastos-aprobar', `Expenses ${ui('Por aprobar').toLowerCase()}`)}
${pantalla('d-gasto-detalle', 'The detail, with the photo of the receipt')}

<h3>${ui('Liquidación')}</h3>
<p>The <strong>${ui('Liquidación')}</strong> tab groups, per person, what has been approved that each one <strong>paid out of their own pocket</strong>. When you make the transfer or include it in the payroll, mark it as paid: the expenses move to «${ui('Pagado')}» and the person receives a notification. Expenses paid with a company card are not reimbursed.</p>
${pantalla('d-gastos-liquidacion', 'Reimbursement: what is owed to each person')}

<h3>Categories and mileage <small>(Admin)</small></h3>
<p>Besides the built-in categories, under ${b(ui('Categorías'))} you create the company's <strong>own</strong> ones (for example, protective equipment). The rate per kilometre is set under <strong>${ui('Empresa')} › ${ui('Gastos')}</strong>.</p>
${pantalla('d-gastos-categorias', 'Custom expense categories')}
<p>For accounting, the expenses report (chapter {{cap:informes}}) gathers all of the month's expenses with their status and the receipts in an annex.</p>
`,
  },
  {
    id: 'documentos-gestion',
    title: 'Documents, payslips and monthly timesheet',
    lead: 'Sending documents to read or sign, with deadlines and reminders; splitting payslips by ID number; and the monthly signed timesheet.',
    html: `
<h3>Sending a document</h3>
${pasos(
  `Under <strong>${ui('Documentos')}</strong>, tap ${b(ui('Enviar'))} and choose the file (PDF or image, up to 10 MB).`,
  'Give it a title and type: contract, health and safety, notice…',
  'Choose the <strong>recipients</strong>: specific people, a department or all staff.',
  'Decide what you are asking for: <strong>confirm reading</strong> or <strong>sign</strong>.',
  'If you like, set a <strong>deadline</strong>.',
)}
${pantalla('d-documento-enviar', 'Sending a document to sign, with a deadline')}
<h4>Deadlines and reminders</h4>
<p>With a deadline, HR-Core reminds whoever has not dealt with the document: <strong>three days before</strong>, <strong>on the day</strong> and, once overdue, <strong>every three days</strong> until they sign or read it.</p>
<h4>Tracking</h4>
<p>In the <strong>${ui('Enviados')}</strong> tab, each document shows a bar with how many people have read or signed it. Expand it to see each person's status and download the signed PDF, with its certificate page (signer, ID number, date and time, and the document's SHA-256 fingerprint).</p>
${pantalla('d-documento-seguimiento', 'Documents sent and their tracking')}

<h3>Payslips by ID number <small>(Admin)</small></h3>
<p>There is no need to split your payroll provider's PDF or send payslips one by one.</p>
${pasos(
  `Under <strong>${ui('Documentos')}</strong>, tap ${b(ui('Enviar nóminas'))} and upload the PDF with all of the month's payslips.`,
  'HR-Core reads the <strong>Spanish ID number (DNI or NIE) on each page</strong> and assigns it to the right person.',
  'Check the split. Pages without an owner are flagged: you can assign them by hand or leave them unsent.',
  `Tap ${b(ui('Enviar nóminas'))}. Each person receives only their own.`,
)}
${pantalla('d-nominas', 'The payroll provider\'s PDF, split by ID number')}
${lista(
  'For this to work, each person needs their ID number in their profile, and the PDF must contain text (not a scanned image).',
  'If you do not send it, the PDF is deleted automatically after 24 hours.',
  `${b(ui('Descargar un PDF de ejemplo'))} creates a test file with your staff's ID numbers, so you can see how it works.`,
)}

<h3>Monthly timesheet</h3>
<p>Spanish law requires a daily record of working hours (art. 34.9 of the Workers' Statute) and a monthly summary of each person's hours (art. 35.5). With HR-Core, each person receives the <strong>record for the previous month</strong> as a document to sign or confirm.</p>
${lista(
  `By hand: under <strong>${ui('Documentos')}</strong>, send the monthly timesheet for the month you choose.`,
  `Automatically: under <strong>${ui('Empresa')} › ${ui('Registro mensual de jornada')}</strong> you turn on automatic sending, the day of the month it goes out and whether a signature is required or reading is enough.`,
)}
${recorte('d-empresa-registro', 'Automatic sending of the monthly timesheet')}
`,
  },
  {
    id: 'formacion-gestion',
    title: 'Training, certificates and expiry',
    lead: "Your people's medical check-ups, health and safety courses and licences, with reminders before they expire.",
    html: `
<p>In <strong>${ui('Formación')}</strong> you see at a glance who is up to date: how many certificates are <strong>expired</strong>, how many <strong>expire soon</strong> (30 days or less) and how many are <strong>up to date</strong>. Filter by status or by person.</p>
${pantalla('d-formacion', "The team's training and certificates")}
<h3>Adding a certificate</h3>
${pasos(
  `Tap ${b(ui('Registrar'))}.`,
  'Choose the <strong>person</strong> and the <strong>type</strong>: medical check-up, health and safety, machinery licence, driving licence or other.',
  'Give it a clear <strong>name</strong> (for example "20 h construction health and safety" or "Forklift"), the issue date and the <strong>expiry</strong> date. If it does not expire, leave the date empty.',
  'Attach the <strong>proof</strong> as a PDF or image, if you have it, and save.',
)}
${pantalla('d-formacion-registrar', 'Adding training or a certificate')}
<h3>Renewal and reminders</h3>
${lista(
  `${b(ui('Renovar'))} records the new one with its dates: the previous one stops counting and sending reminders, and stays in the history.`,
  'HR-Core reminds the person and their manager <strong>30 days</strong> before, <strong>7 days</strong> before and on the expiry day. If you change the date, the reminders start again.',
  'Each person sees theirs on their phone; they cannot add them themselves.',
)}
`,
  },
  {
    id: 'canal-gestion',
    title: 'Whistleblowing channel',
    lead: 'The internal reporting system required by Spanish Law 2/2023: only for the channel managers.',
    html: `
<p>Companies with 50 or more people must have a channel to report wrongdoing confidentially or anonymously. An admin turns it on in <strong>${ui('Empresa')} › ${ui('Canal de denuncias')}</strong> and appoints the <strong>channel managers</strong>. Only they see <strong>${ui('Denuncias recibidas')}</strong> and read the reports; admins do not, just for being admins.</p>
${recorte('d-empresa-canal', 'Turning on the channel and appointing managers')}
<h3>Handling a report</h3>
${pantalla('d-canal', 'Reports received, with their deadlines')}
${pasos(
  `${b(ui('Acusar recibo'))} within <strong>7 days</strong>. The reporter gets an automatic message.`,
  `${b(ui('Iniciar investigación'))} when you start acting on it.`,
  'Write to the reporter from the same screen: they read your messages with their code and can reply.',
  `${b(ui('Cerrar'))} with the outcome (founded, not confirmed, not admitted or forwarded to the authority) and, if you like, a final response. You must respond within <strong>3 months</strong>; in particularly complex cases, ${b(ui('Ampliar plazo 3 meses'))} once, with the reason.`,
)}
${pantalla('d-canal-detalle', 'A report: content, status and messages')}
<p>You are notified when a report or a message arrives, and before the acknowledgement and response deadlines. Notifications and emails never include the content.</p>
<h3>Register and retention</h3>
<p>The <strong>${ui('Libro-registro')}</strong> tab records what was done with each report (received, acknowledged, messages, investigation, extension, closure), without its content.</p>
${pantalla('d-canal-registro', 'The register')}
${lista(
  'Content and messages are stored encrypted and apart from the rest of the data.',
  'If no action has started <strong>3 months</strong> after receipt, the content is deleted automatically and only the register entry remains. Nothing is kept for more than 10 years.',
)}
${nota('HR-Core provides the tool. The company must have its governing body appoint the person in charge of the system, notify the Independent Whistleblower Protection Authority, and approve and publish the system\'s policy. Check with your legal adviser.', 'ojo')}
`,
  },
  {
    id: 'equipo',
    title: 'Team, new staff and invitations',
    lead: 'Adding staff one by one or all at once, and organising them by department.',
    html: `
<p>The <strong>${ui('Equipo')}</strong> section lists people with their role and department, pending invitations and departments. Managers can view it; adding and changing people is for admins.</p>
${pantalla('d-equipo', `${ui('Equipo')}: people, invitations and departments`)}

<h3>Inviting someone</h3>
${pasos(
  `Tap ${b(ui('Invitar'))} and enter their email and name.`,
  'Choose the role (employee, manager, admin or inspector) and the department.',
  'Send it. The person receives a link valid for <strong>seven days</strong> to choose their password.',
)}
<p>Pending invitations are listed so you can ${b(ui('Reenviar'))} or revoke them.</p>
${pantalla('d-invitar', 'Inviting someone')}

<h3>Bulk import</h3>
<p>To add all your staff at once, tap ${b('Import template')}:</p>
${pasos(
  `${b(ui('Descargar la plantilla'))} gives you the file with the columns ready.`,
  'Fill it in with Excel (or save it as CSV): one row per person.',
  'Upload it. HR-Core shows which rows are correct and which have errors before creating anything.',
  'Confirm. Each person receives their invitation with their details already prepared: department, job title, hours and ID number.',
)}
${pantalla('d-importar', 'Bulk import from Excel or CSV')}

<h3>Each person's profile</h3>
<p>Tap someone to open <strong>${ui('Gestionar miembro')}</strong>:</p>
${lista(
  '<strong>Role</strong> and <strong>department</strong>.',
  '<strong>Conditions</strong>: holiday days, annual and weekly hours if they differ from the general ones, and <strong>hourly cost</strong>, which feeds the cost per site report.',
  '<strong>Kiosk</strong>: generate their card to identify themselves on the tablet (a new card cancels the previous one), and clear their PIN so they can choose another if they have forgotten it.',
  'Deactivate their access when they leave the company: they can no longer sign in, and their working-time record is kept.',
  `${b(ui('Quitar el doble factor'))} <small>(Admin)</small>, if they have lost their phone and their recovery codes. They are notified by email and can set it up again. If they also work for another company, it is done on the server.`,
)}
${pantalla('d-miembro', ui('Gestionar miembro'))}

<h3>Departments and managers</h3>
<p>Create the departments you need (Site, Office…) and, with ${b(ui('Responsables'))}, set who is in charge of each one. A manager with departments only sees and manages their people; with none, they see the whole company.</p>
${pantalla('d-departamento-responsables', 'Managers of a department')}
`,
  },
  {
    id: 'ubicaciones',
    title: 'Locations, QR posters and kiosks',
    lead: 'Workplaces, their perimeter and the two ways of clocking in without relying on the phone\'s GPS.',
    html: `
<h3>Locations</h3>
<p>A location is a workplace: a site, a warehouse, the office. Under <strong>${ui('Ubicaciones')}</strong> you see them on the map and in the list, each with its radius.</p>
${pantalla('d-ubicaciones', 'The company\'s workplaces')}
${pasos(
  'Add a new location and search for the address, or place the pin on the map.',
  'Adjust the perimeter <strong>radius</strong>: anyone clocking in inside it is «at the location»; outside, the clock-in is flagged.',
  'Choose a colour to tell it apart on the rota and in reports.',
  'When the site is finished, deactivate it: it is no longer offered for clocking in and its history is kept.',
)}
${nota('A radius that is too tight causes false warnings: a phone\'s GPS can drift by tens of metres, especially between buildings. Between 80 and 150 metres usually works well for an urban site.', 'truco')}

<h3>Poster with a QR code</h3>
<p>Each location's page has a <strong>${ui('Cartel con código QR')}</strong> section that produces a poster ready to print and put up at the entrance. Scanning it with a phone counts as presence at that workplace <strong>even without GPS</strong>: the answer for basements, warehouses and indoor spaces.</p>
<p>If you suspect someone has photographed the poster to clock in from elsewhere, generate a new code: the old poster stops working and you only need to print the new one.</p>
${pantalla('d-ubicacion', 'A location\'s page: perimeter, colour and QR poster')}

<h3>Clock-in kiosks <small>(Admin)</small></h3>
<p>A kiosk is a <strong>tablet fixed at the entrance</strong> where each person clocks in with their PIN or their card. It counts as presence at the kiosk's location.</p>
${pasos(
  `Under <strong>${ui('Empresa')} › ${ui('Quioscos de fichaje')}</strong>, type a name, choose its location and tap ${b(ui('Añadir quiosco'))}.`,
  'A <strong>pairing code</strong> appears; it expires after a few minutes and can only be used once.',
  `On the tablet, open the HR-Core address ending in <strong>/kiosk</strong>, enter the code and tap ${b(ui('Emparejar'))}.`,
  'The tablet switches to kiosk mode. It is best to install it as an app and leave it fixed, plugged in and with the screen always on.',
)}
${pantalla('d-quiosco-codigo', 'The code to pair the tablet')}
${pantalla('k-emparejar', 'On the tablet: entering the code', 'tablet')}
${pantalla('k-fichar', 'After the PIN, the person chooses what to clock', 'tablet')}
${lista(
  `Each person chooses their PIN under <strong>${ui('Ajustes')} › ${ui('PIN del quiosco')}</strong>.`,
  `<strong>Cards</strong> are printed from each person's profile in ${ui('Equipo')}; the card identifies them, and the PIN is still required.`,
  'If a tablet is lost or replaced, a new code unlinks it and lets you pair another one.',
)}
${recorte('d-empresa-quioscos', 'The company\'s kiosks and their status')}
`,
  },
  {
    id: 'informes',
    title: 'Reports, payroll export and cost per site',
    lead: 'The month\'s official records, the file for your payroll provider and what each site costs in hours and money.',
    html: `
<h3>Reports</h3>
<p>Under <strong>${ui('Informes')}</strong> you choose the month and the person, and download straight away:</p>
${tabla(
  ['Report', 'What it is for', 'Formats'],
  [
    ['Working-time record', 'The month\'s official record: start, end, breaks, regular hours and overtime, with space for signatures. Ready for an inspection.', 'PDF · Excel · CSV'],
    ['Detailed report with locations', 'Each segment with its exact time, coordinates, address, perimeter and photos. For checking records.', 'PDF'],
    ['Expenses report', 'The month\'s expenses with their status, what is awaiting reimbursement and the receipts in an annex.', 'PDF · Excel · CSV'],
    ['Record for all staff', 'Each person\'s record for the month, in an Excel file with a summary or in a single PDF.', 'Excel · PDF'],
    [ui('Exportación para la gestoría'), 'One row per person with the month\'s hours, time off and expenses.', 'Excel · CSV'],
  ],
)}
${pantalla('d-informes', 'The month\'s reports')}
${nota('Only approved workdays are included, and reports are generated on the spot with current data. They come out in the <strong>language you are using the app in</strong>, Spanish or English. The <strong>Inspector</strong> role can view and download these records without being able to change anything.')}

<h3>The file for your payroll provider <small>(Admin)</small></h3>
<p>Every payroll provider asks for the data in its own way. Under <strong>${ui('Empresa')} › ${ui('Exportación para la gestoría')}</strong> you choose <strong>which columns</strong> the monthly file includes and <strong>in which order</strong>: ID number, name, department, days worked, regular, overtime, night and travel hours, holiday and sick days, expenses… You set it up once and then just download it each month.</p>
${recorte('d-empresa-gestoria', 'The columns of the payroll file')}

<h3>${ui('Coste por obra')} <small>(Admin)</small></h3>
<p><strong>${ui('Coste por obra')}</strong> combines the hours clocked at each location with each person's hourly cost and the expenses charged to that site. For each month you see the total hours, staff cost, expenses and the breakdown by location, and you can take it away with ${b(ui('Descargar en Excel'))}.</p>
${pantalla('d-coste-obra', 'Hours, staff cost and expenses for each site')}
${nota('For reliable figures, fill in the <strong>hourly cost</strong> in each person\'s profile (chapter {{cap:equipo}}) and ask the team to link each expense to its site.', 'truco')}
`,
  },
  {
    id: 'empresa',
    title: 'Company settings',
    lead: 'Branding, working-time rules and privacy and disconnection commitments. Admins only.',
    html: `
<p>Everything is under the <strong>${ui('Empresa')}</strong> section.</p>
<h3>Details and branding</h3>
<p>Under <strong>${ui('Datos de la empresa')}</strong> are the company name and its tax ID, which appear in official reports. Under <strong>${ui('Marca de la empresa')}</strong> you set the trading name, the <strong>logo</strong> and the <strong>colour</strong>: the app and the PDFs use them. If the colour you choose is very light, HR-Core darkens it just enough for text to stay readable.</p>
${recorte('d-empresa-marca', ui('Marca de la empresa'))}

<h3>${ui('Jornada y fichaje')}</h3>
${lista(
  'The company\'s <strong>time zone</strong>: used for days, night shifts and reports.',
  '<strong>Night window</strong>: between which hours work counts as night work.',
  '<strong>Default radius</strong> for new locations.',
  '<strong>Manual workdays</strong>: whether staff can add workdays (always pending approval) or only managers.',
  '<strong>Photo when starting and finishing</strong>: whoever cannot take it still clocks in and is marked «no photo».',
  '<strong>Punctuality tolerance</strong>, in minutes.',
)}
${recorte('d-empresa-jornada', 'Working-time and clock-in rules')}
<p>In the same section, <strong>${ui('Exigir doble factor a administración y responsables')}</strong> makes anyone with those roles set up an authenticator app (chapter {{cap:ajustes}}) before they can keep using HR-Core in this company.</p>

<h3>${ui('Privacidad y desconexión')}</h3>
${lista(
  '<strong>Clock-in photo retention</strong>: after the period, photos are deleted; the rest of the clock-in is kept.',
  '<strong>Clock-in position retention</strong>: after the period, the coordinates and address of each clock-in are deleted. Times and the work location are kept for the four years the working time record requires.',
  '<strong>Right-to-disconnect hours</strong>: outside working hours no notifications reach phones; they show in the app and push arrives when the period ends (art. 88 of the Spanish data protection act). It can be extended to Saturdays and Sundays.',
  '<strong>Location notice</strong>: your company\'s own text that each person reads before clocking in with location for the first time. It states who looks at that data and why.',
)}
${recorte('d-empresa-privacidad', 'Retention periods, right to disconnect and information for staff')}
${nota('Before you start clocking in with location, inform your staff and their representatives that geolocation will be used and for what purpose. The text in this section helps you keep a record, but it does not replace that communication.', 'ojo')}

<h3>Everything else, in its own chapter</h3>
${tabla(
  [`${ui('Empresa')} section`, 'Where it is explained'],
  [
    [ui('Alertas de jornada'), 'Chapter {{cap:alertas}}'],
    [ui('Registro mensual de jornada'), 'Chapter {{cap:documentos-gestion}}'],
    [ui('Exportación para la gestoría'), 'Chapter {{cap:informes}}'],
    [`${ui('Gastos')} (rate per kilometre)`, 'Chapter {{cap:gastos-gestion}}'],
    [ui('Calendario laboral y vacaciones'), 'Chapter {{cap:ausencias-gestion}}'],
    [ui('Quioscos de fichaje'), 'Chapter {{cap:ubicaciones}}'],
    [ui('Canal de denuncias'), 'Chapter {{cap:canal-gestion}}'],
  ],
)}
`,
  },
];
