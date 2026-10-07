export type Language = "ru" | "kk";
export const languages: { value: Language; label: string }[] = [
  { value: "ru", label: "Русский" },
  { value: "kk", label: "Қазақша" },
];
export const localeFor = (language: Language) =>
  language === "kk" ? "kk-KZ" : "ru-KZ";
export const normalizeLanguage = (value?: string | null): Language =>
  (typeof value === "string" ? value.toLowerCase().split(/[-_,;]/)[0] : "") ===
  "kk"
    ? "kk"
    : "ru";
export const timeZone = "Asia/Qyzylorda";
// Some browser/native Intl builds omit Kazakh month names. Use explicit names
// and Intl only for numeric parts and Kazakhstan timezone conversion.
const calendarNames = {
  ru: {
    months: [
      "января",
      "февраля",
      "марта",
      "апреля",
      "мая",
      "июня",
      "июля",
      "августа",
      "сентября",
      "октября",
      "ноября",
      "декабря",
    ],
    short: [
      "янв.",
      "февр.",
      "мар.",
      "апр.",
      "мая",
      "июн.",
      "июл.",
      "авг.",
      "сент.",
      "окт.",
      "нояб.",
      "дек.",
    ],
    weekdays: [
      "воскресенье",
      "понедельник",
      "вторник",
      "среда",
      "четверг",
      "пятница",
      "суббота",
    ],
    weekShort: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"],
  },
  kk: {
    months: [
      "қаңтар",
      "ақпан",
      "наурыз",
      "сәуір",
      "мамыр",
      "маусым",
      "шілде",
      "тамыз",
      "қыркүйек",
      "қазан",
      "қараша",
      "желтоқсан",
    ],
    short: [
      "қаң.",
      "ақп.",
      "нау.",
      "сәу.",
      "мам.",
      "мау.",
      "шіл.",
      "там.",
      "қыр.",
      "қаз.",
      "қар.",
      "жел.",
    ],
    weekdays: [
      "жексенбі",
      "дүйсенбі",
      "сейсенбі",
      "сәрсенбі",
      "бейсенбі",
      "жұма",
      "сенбі",
    ],
    weekShort: ["жс", "дс", "сс", "ср", "бс", "жм", "сб"],
  },
};
const zonedParts = (value: string | Date) => {
  const date =
    typeof value === "string"
      ? new Date(value.length === 10 ? value + "T12:00:00+05:00" : value)
      : value;
  if (Number.isNaN(date.getTime())) return null;
  return Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
};
export function formatDate(
  value: string | Date,
  language: Language,
  style: "short" | "full" | "numeric" | "weekday" = "short",
) {
  const parts = zonedParts(value);
  if (!parts) return "—";
  const names = calendarNames[language],
    month = Number(parts.month) - 1;
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    parts.weekday,
  );
  if (style === "weekday") return names.weekShort[weekday];
  if (style === "numeric") return `${parts.day}.${parts.month}.${parts.year}`;
  if (style === "full")
    return language === "kk"
      ? `${parts.year} ж. ${Number(parts.day)} ${names.months[month]}, ${names.weekdays[weekday]}`
      : `${names.weekdays[weekday]}, ${Number(parts.day)} ${names.months[month]} ${parts.year} г.`;
  return `${Number(parts.day)} ${names.short[month]}`;
}
export function formatTime(value: string | Date) {
  const parts = zonedParts(value);
  return parts ? `${parts.hour}:${parts.minute}` : "—";
}
export type Params = Record<string, string | number>;

// English source keys are developer identifiers. Only RU/KK are user-selectable.
const rows = `
Settings|Настройки|Баптаулар
Language|Язык|Тіл
App language|Язык приложения|Қолданба тілі
Language saved on this device.|Язык сохраняется на этом устройстве.|Тіл осы құрылғыда сақталады.
Could not save language. Please try again.|Не удалось сохранить язык. Повторите попытку.|Тілді сақтау мүмкін болмады. Қайталап көріңіз.
Kazakhstan|Казахстан|Қазақстан
Region and formats|Регион и форматы|Аймақ және пішімдер
KZT · Kazakhstan time (UTC+5)|Тенге (₸) · Время Казахстана (UTC+5)|Теңге (₸) · Қазақстан уақыты (UTC+5)
Today|Сегодня|Бүгін
Projects|Объекты|Нысандар
Project|Объект|Нысан
Reports|Отчёты|Есептер
Requests|Заявки|Өтінімдер
More|Ещё|Тағы
Account|Аккаунт|Аккаунт
Your account|Ваш аккаунт|Аккаунтыңыз
Account & connection|Настройки и подключение|Баптаулар және қосылым
Your profile and server|Язык, профиль и сервер|Тіл, профиль және сервер
Your workspace|Рабочее пространство|Жұмыс кеңістігі
Workspace|Рабочее пространство|Жұмыс кеңістігі
Overview|Обзор|Шолу
Daily reports|Журнал работ|Жұмыс журналы
Daily report|Ежедневный отчёт|Күнделікті есеп
Report|Отчёт|Есеп
Purchase request|Заявка на закупку|Сатып алуға өтінім
Procurement|Снабжение|Жабдықтау
Workers|Работники|Жұмысшылар
Workforce|Персонал|Қызметкерлер
Equipment|Техника|Техника
Photo journal|Фотожурнал|Фотожурнал
Site photos|Фото объекта|Нысан фотолары
Cameras|Камеры|Камералар
Camera|Камера|Камера
Site cameras|Камеры объекта|Нысан камералары
Activity|История действий|Әрекеттер тарихы
Activity log|История действий|Әрекеттер тарихы
All projects|Все объекты|Барлық нысандар
Choose project|Выбрать объект|Нысанды таңдау
Choose a project|Выберите объект|Нысанды таңдаңыз
Project scope|Объекты для просмотра|Көрсетілетін нысандар
Project filter|Фильтр по объекту|Нысан бойынша сүзгі
Today on site|Сегодня на объектах|Бүгінгі жұмыстар
Workers on site|Работники на объекте|Нысандағы жұмысшылар
Open requests|Открытые заявки|Ашық өтінімдер
Write today's report|Заполнить отчёт за сегодня|Бүгінгі есепті толтыру
Needs attention|Требует внимания|Назар аударыңыз
All active sites have submitted a report.|Все действующие объекты сдали отчёт.|Барлық белсенді нысан есеп тапсырды.
Recorded today · tap to see the reasons|За сегодня · нажмите, чтобы узнать причины|Бүгін · себептерін көру үшін басыңыз
Urgent requests|Срочные заявки|Шұғыл өтінімдер
View all|Все|Барлығы
No urgent requests|Срочных заявок нет|Шұғыл өтінімдер жоқ
Your team's urgent and critical requests appear here.|Здесь появятся срочные и критические заявки команды.|Мұнда топтың шұғыл және аса маңызды өтінімдері көрсетіледі.
Your projects|Ваши объекты|Нысандарыңыз
Ready for your first project|Добавьте первый объект|Алғашқы нысанды қосыңыз
Add a site to start keeping your team and daily work in one place.|Создайте объект, чтобы вести учёт команды и ежедневных работ.|Топ пен күнделікті жұмыстардың есебін жүргізу үшін нысан қосыңыз.
A clear view of every site.|Ход работ по каждому объекту.|Әр нысандағы жұмыс барысы.
New project|Новый объект|Жаңа нысан
No projects yet|Объектов пока нет|Әзірге нысандар жоқ
Projects assigned to you will appear here.|Здесь появятся назначенные вам объекты.|Мұнда сізге бекітілген нысандар көрсетіледі.
The day’s work, recorded and reviewed.|Выполненные работы и согласование отчётов.|Орындалған жұмыстар мен есептерді келісу.
What your sites need to keep moving.|Всё необходимое для работы на объектах.|Нысандардағы жұмысқа қажеттінің бәрі.
New report|Новый отчёт|Жаңа есеп
New request|Новая заявка|Жаңа өтінім
Show|Показать|Көрсету
Needed|Требуется|Қажет
No reports in this view|Отчётов по выбранному фильтру нет|Бұл сүзгі бойынша есептер жоқ
No requests in this view|Заявок по выбранному фильтру нет|Бұл сүзгі бойынша өтінімдер жоқ
Try another filter or add a new record.|Измените фильтр или добавьте запись.|Сүзгіні өзгертіңіз немесе жазба қосыңыз.
Attendance and your site team|Табель и команда объекта|Табель және нысан тобы
Check-ins, working hours and downtime|Прибытие, рабочие часы и простои|Келу, жұмыс уақыты және бос тұру
Before, during and after|До, во время и после работ|Жұмысқа дейін, жұмыс кезінде және кейін
Open your site camera systems|Доступ к камерам объектов|Нысан камераларына кіру
Changes across your workspace|Изменения в рабочем пространстве|Жұмыс кеңістігіндегі өзгерістер
Attendance is recorded using server time.|Время прихода и ухода фиксирует сервер.|Келу және кету уақытын сервер тіркейді.
Add worker|Добавить работника|Жұмысшы қосу
Check out|Отметить уход|Кетуді белгілеу
Check in|Отметить приход|Келуді белгілеу
No workers registered|Работники ещё не добавлены|Жұмысшылар әлі қосылмаған
See what’s working and what’s waiting.|Работа техники и причины простоев.|Техниканың жұмысы және бос тұру себептері.
Add equipment|Добавить технику|Техника қосу
No working hours logged today|За сегодня часы ещё не внесены|Бүгінгі жұмыс сағаттары енгізілмеген
No equipment registered|Техника ещё не добавлена|Техника әлі қосылмаған
Keep a visual record of the work.|Фиксируйте ход работ на фото.|Жұмыс барысын фотоға түсіріңіз.
Add a photo|Добавить фото|Фото қосу
Sample photo|Демонстрационное фото|Үлгі фото
No photos yet|Фотографий пока нет|Әзірге фотолар жоқ
Take a photo on site or choose one from your library.|Сделайте фото на объекте или выберите из галереи.|Нысанда фото түсіріңіз немесе галереядан таңдаңыз.
Camera feeds open in your provider’s app or browser.|Камеры открываются в приложении поставщика или браузере.|Камералар жеткізушінің қолданбасында немесе браузерде ашылады.
Add camera link|Добавить ссылку на камеру|Камера сілтемесін қосу
Open camera|Открыть камеру|Камераны ашу
No camera link configured yet.|Ссылка на камеру ещё не указана.|Камера сілтемесі әлі көрсетілмеген.
Edit link|Изменить ссылку|Сілтемені өзгерту
No cameras connected|Камеры не подключены|Камералар қосылмаған
Recent changes visible to your account.|Последние изменения, доступные вашему аккаунту.|Аккаунтыңызға қолжетімді соңғы өзгерістер.
No activity yet|Действий пока нет|Әзірге әрекеттер жоқ
Location|Местоположение|Орналасқан жері
Project manager|Руководитель проекта|Жоба жетекшісі
Target completion|Срок завершения|Аяқтау мерзімі
About this project|Об объекте|Нысан туралы
Write a report|Заполнить отчёт|Есеп толтыру
New purchase request|Новая заявка на закупку|Сатып алуға жаңа өтінім
Completed work|Выполненные работы|Орындалған жұмыстар
Materials|Материалы|Материалдар
Problems and delays|Проблемы и задержки|Мәселелер мен кешігулер
Weather|Погода|Ауа райы
Acknowledged by|Подтвердил|Растаған
Original site notes|Исходные заметки|Бастапқы жазбалар
Attach a photo|Прикрепить фото|Фото тіркеу
Quantity|Количество|Саны
Category|Категория|Санат
Needed by|Нужно к дате|Қажет күні
Responsible|Ответственный|Жауапты
Details|Подробности|Мәліметтер
Comments|Комментарии|Пікірлер
Add comment|Добавить комментарий|Пікір қосу
Type|Тип|Түрі
Registration|Регистрационный номер|Тіркеу нөмірі
Operator|Оператор техники|Техника операторы
Check equipment out|Отметить выезд техники|Техниканың кетуін белгілеу
Check equipment in|Отметить прибытие техники|Техниканың келуін белгілеу
Log working hours|Внести рабочие часы|Жұмыс сағаттарын енгізу
Working hours|Рабочие часы|Жұмыс сағаттары
Report assistant|Помощник по отчётам|Есеп көмекшісі
Local rules · no language model|Локальные правила · без языковой модели|Жергілікті ережелер · тілдік модельсіз
AI draft reviewed by the report author|Черновик ИИ проверен автором отчёта|ЖИ нобайын есеп авторы тексерген
Review suggested purchase request|Проверить предложенную заявку|Ұсынылған өтінімді тексеру
Edit details|Редактировать|Өңдеу
Submit for review|Отправить на согласование|Келісуге жіберу
Approve|Согласовать|Келісу
Reject with reason|Отклонить с причиной|Себебін көрсетіп қабылдамау
Accept request|Принять заявку|Өтінімді қабылдау
Start procurement|Начать закупку|Сатып алуды бастау
Mark purchased|Отметить закупку|Сатып алынғанын белгілеу
Mark in delivery|Передать в доставку|Жеткізуге беру
Confirm delivery|Подтвердить доставку|Жеткізілгенін растау
Close request|Закрыть заявку|Өтінімді жабу
Share PDF|Поделиться PDF|PDF бөлісу
Share Excel|Поделиться Excel|Excel бөлісу
Your session expired. Please sign in again.|Сеанс истёк. Войдите снова.|Сеанс аяқталды. Қайта кіріңіз.
The development server address changed. Please sign in again.|Адрес сервера разработки изменился. Войдите снова.|Әзірлеу серверінің мекенжайы өзгерді. Қайта кіріңіз.
Close this form?|Закрыть форму?|Пішінді жабу керек пе?
Your report text is saved as a draft on this phone.|Текст отчёта сохранён как черновик на этом телефоне.|Есеп мәтіні осы телефонда нобай ретінде сақталды.
Unsaved changes will be lost.|Несохранённые изменения будут потеряны.|Сақталмаған өзгерістер жойылады.
Keep editing|Продолжить редактирование|Өңдеуді жалғастыру
Close form|Закрыть форму|Пішінді жабу
Session expired|Сеанс истёк|Сеанс аяқталды
Sign in again to continue. Your report draft remains on this phone.|Войдите снова. Черновик отчёта сохранён на этом телефоне.|Қайта кіріңіз. Есеп нобайы осы телефонда сақталған.
Sign in|Войти|Кіру
Could not complete action|Не удалось выполнить действие|Әрекетті орындау мүмкін болмады
Signed out on this phone|Вы вышли из аккаунта на этом телефоне|Осы телефонда аккаунттан шықтыңыз
The server could not be reached to revoke the session. It expires automatically within 24 hours.|Не удалось связаться с сервером для завершения сеанса. Он истечёт автоматически в течение 24 часов.|Сеансты аяқтау үшін серверге қосылу мүмкін болмады. Ол 24 сағат ішінде автоматты түрде аяқталады.
Opening your workspace…|Открываем рабочее пространство…|Жұмыс кеңістігі ашылуда…
Let’s reconnect|Восстановим подключение|Қосылымды қалпына келтірейік
Loading your workspace…|Загружаем рабочее пространство…|Жұмыс кеңістігі жүктелуде…
Try again|Повторить|Қайталау
Change connection / sign out|Сменить сервер / выйти|Серверді ауыстыру / шығу
Server connection|Подключение к серверу|Серверге қосылу
Android & iPhone app · v0.1.0|Приложение Android и iPhone · v0.1.0|Android және iPhone қолданбасы · v0.1.0
You’re using a demonstration workspace.|Вы используете демонстрационное пространство.|Сіз демонстрациялық кеңістікті пайдаланып отырсыз.
Sign out|Выйти|Шығу
Sign out?|Выйти из аккаунта?|Аккаунттан шығу керек пе?
Your saved report draft will stay on this phone for your next sign-in.|Черновик отчёта останется на телефоне до следующего входа.|Есеп нобайы келесі кіргенге дейін телефонда сақталады.
Cancel|Отмена|Бас тарту
Confirm|Подтвердить|Растау
Back to workspace|Назад к разделам|Бөлімдерге оралу
Edit|Редактировать|Өңдеу
New|Новая|Жаңа
Close|Закрыть|Жабу
Saved, but the latest list could not be loaded. Pull down to refresh.|Сохранено, но список не обновился. Потяните вниз для обновления.|Сақталды, бірақ тізім жаңартылмады. Жаңарту үшін төмен тартыңыз.
This record is no longer available.|Эта запись больше недоступна.|Бұл жазба енді қолжетімсіз.
The server needs the mobile authentication update. Restart the Siteflow backend.|Обновите и перезапустите сервер Siteflow для входа из приложения.|Қолданбадан кіру үшін Siteflow серверін жаңартып, қайта іске қосыңыз.
Your team. Your workspace.|Ваша команда. Ваши объекты.|Тобыңыз. Нысандарыңыз.
A good day starts here.|Рабочий день под контролем.|Жұмыс күні бақылауда.
Create your company’s construction workspace.|Создайте рабочее пространство строительной компании.|Құрылыс компаниясының жұмыс кеңістігін жасаңыз.
Your sites, your team, and the work ahead. All in one place.|Объекты, команда и задачи — в одном приложении.|Нысандар, топ және міндеттер — бір қолданбада.
Server address|Адрес сервера|Сервер мекенжайы
Your name|Ваше имя|Атыңыз
Company name|Название компании|Компания атауы
Email|Электронная почта|Электрондық пошта
Password · at least 12 characters|Пароль · не менее 12 символов|Құпиясөз · кемінде 12 таңба
Password|Пароль|Құпиясөз
Create workspace|Создать пространство|Кеңістік жасау
Already have an account? Sign in|Уже есть аккаунт? Войти|Аккаунтыңыз бар ма? Кіру
Create your company workspace|Создать пространство компании|Компания кеңістігін жасау
Take a look around|Познакомьтесь с приложением|Қолданбамен танысыңыз
Try the demo with sample construction data.|Попробуйте демоверсию с примерами строительных данных.|Құрылыс деректерінің үлгілері бар демо нұсқаны көріңіз.
Demo role|Роль в демоверсии|Демо нұсқадағы рөл
Open demo workspace|Открыть демоверсию|Демо нұсқаны ашу
For local testing, connect your phone and computer to the same Wi-Fi and use the server address printed by npm run mobile.|Для локального тестирования подключите телефон и компьютер к одной сети Wi-Fi. Адрес сервера указан в выводе npm run mobile.|Жергілікті сынақ үшін телефон мен компьютерді бір Wi-Fi желісіне қосыңыз. Сервер мекенжайы npm run mobile нәтижесінде көрсетілген.
The saved draft could not be opened.|Не удалось открыть сохранённый черновик.|Сақталған нобайды ашу мүмкін болмады.
This phone could not save the draft locally. Keep the form open until you save it.|Не удалось сохранить черновик на телефоне. Не закрывайте форму до сохранения.|Нобайды телефонда сақтау мүмкін болмады. Сақтағанға дейін пішінді жаппаңыз.
Camera permission is needed to take a photo. You can also choose a photo from your library.|Для съёмки разрешите доступ к камере. Также можно выбрать фото из галереи.|Фото түсіру үшін камераға рұқсат беріңіз. Галереядан да фото таңдауға болады.
This photo is too large. Choose a smaller photo.|Фото слишком большое. Выберите файл меньшего размера.|Фото тым үлкен. Кішірек файл таңдаңыз.
Add your site notes first.|Сначала добавьте заметки с объекта.|Алдымен нысан туралы жазбаларды енгізіңіз.
Choose a project first.|Сначала выберите объект.|Алдымен нысанды таңдаңыз.
Opening draft…|Открываем черновик…|Нобай ашылуда…
Your last report draft was restored from this phone.|Последний черновик отчёта восстановлен с этого телефона.|Соңғы есеп нобайы осы телефоннан қалпына келтірілді.
Create a project before adding site records.|Создайте объект перед добавлением записей.|Жазбалар қоспас бұрын нысан жасаңыз.
Report title|Название отчёта|Есеп атауы
Electrical work · Block A|Электромонтаж · Блок А|Электр монтажы · А блогы
Date · YYYY-MM-DD|Дата · ГГГГ-ММ-ДД|Күні · ЖЖЖЖ-АА-КК
Work zone|Зона работ|Жұмыс аймағы
Block A, levels 2–3|Блок А, этажи 2–3|А блогы, 2–3-қабаттар
What was completed? What held the team up?|Что выполнено? Что мешало работе?|Не орындалды? Жұмысқа не кедергі болды?
Help structure this report|Помочь оформить отчёт|Есепті рәсімдеуге көмектесу
Structure with local rules|Оформить по локальным правилам|Жергілікті ережелермен рәсімдеу
Review the suggested draft|Проверьте предложенный черновик|Ұсынылған нобайды тексеріңіз
Still needed:|Не хватает данных:|Жетіспейтін деректер:
Use this draft|Использовать черновик|Нобайды қолдану
Suggested text applied. Check the details before saving your draft.|Текст применён. Проверьте данные перед сохранением.|Мәтін қолданылды. Сақтар алдында деректерді тексеріңіз.
Leave blank to use your original notes.|Оставьте пустым, чтобы использовать исходные заметки.|Бастапқы жазбаларды қолдану үшін бос қалдырыңыз.
Equipment used|Использованная техника|Пайдаланылған техника
Materials used|Использованные материалы|Пайдаланылған материалдар
Your name · acknowledgement|Ваше имя · подтверждение|Атыңыз · растау
Saved as a draft for human review. Original notes are retained. Draft text is saved on this phone; submission needs a connection.|Сохраняется как черновик для проверки. Исходные заметки сохраняются. Текст хранится на телефоне; для отправки нужен интернет.|Тексеру үшін нобай ретінде сақталады. Бастапқы жазбалар сақталады. Мәтін телефонда қалады; жіберу үшін интернет қажет.
What do you need?|Что требуется?|Не қажет?
Cable trays, 200 × 50 mm|Кабельные лотки, 200 × 50 мм|Кабельдік науалар, 200 × 50 мм
Priority|Приоритет|Басымдық
Unit|Единица измерения|Өлшем бірлігі
Needed by · YYYY-MM-DD|Нужно к дате · ГГГГ-ММ-ДД|Қажет күні · ЖЖЖЖ-АА-КК
Procurement manager|Специалист по снабжению|Жабдықтау маманы
Details and reason|Описание и обоснование|Сипаттама және негіздеме
Project name|Название объекта|Нысан атауы
Short code · 2–8 characters|Код объекта · 2–8 символов|Нысан коды · 2–8 таңба
Target completion · YYYY-MM-DD|Срок завершения · ГГГГ-ММ-ДД|Аяқтау мерзімі · ЖЖЖЖ-АА-КК
Completed %|Выполнено, %|Орындалды, %
Planned %|План, %|Жоспар, %
Budget · KZT|Бюджет · ₸|Бюджет · ₸
Description|Описание|Сипаттама
Full name|ФИО|Аты-жөні
Trade / role|Специальность / должность|Мамандығы / лауазымы
Phone number|Номер телефона|Телефон нөмірі
Account assignments can be managed from the desktop workspace.|Привязка аккаунтов настраивается в веб-версии.|Аккаунттарды бекіту веб-нұсқада бапталады.
Equipment name|Название техники|Техника атауы
Equipment type|Вид техники|Техника түрі
Registration / fleet number|Госномер / инвентарный номер|Мемлекеттік / түгендеу нөмірі
Operator name|ФИО оператора|Оператордың аты-жөні
Worked hours|Отработано часов|Жұмыс істеген сағаттар
Idle hours|Часы простоя|Бос тұру сағаттары
Downtime reason|Причина простоя|Бос тұру себебі
No material|Нет материалов|Материалдар жоқ
No work front|Нет фронта работ|Жұмыс учаскесі дайын емес
No prepared work front|Не подготовлен фронт работ|Жұмыс учаскесі дайындалмаған
Equipment failure|Поломка техники|Техника ақауы
Weather delay|Погодные условия|Ауа райына байланысты кідіріс
No operator|Нет оператора|Оператор жоқ
Management delay|Организационная задержка|Ұйымдастыруға байланысты кідіріс
Reason / details|Причина / подробности|Себебі / мәліметтер
Operator name · acknowledgement|ФИО оператора · подтверждение|Оператордың аты-жөні · растау
Total hours must not exceed 24. One log per equipment item per day.|Сумма часов не может превышать 24. Одна запись на единицу техники в день.|Жалпы уақыт 24 сағаттан аспауы тиіс. Әр техникаға күніне бір жазба.
Confirm this equipment has arrived on site.|Подтвердите прибытие техники на объект.|Техниканың нысанға келгенін растаңыз.
Confirm this equipment has left the site.|Подтвердите выезд техники с объекта.|Техниканың нысаннан кеткенін растаңыз.
The server records the check-in/out time.|Сервер фиксирует время прибытия и выезда.|Сервер келу және кету уақытын тіркейді.
Library|Галерея|Галерея
Selected site photo|Выбранное фото объекта|Таңдалған нысан фотосы
Photo caption|Подпись к фото|Фото сипаттамасы
Work stage|Этап работ|Жұмыс кезеңі
Attach to a daily report (optional)|Прикрепить к отчёту (необязательно)|Есепке тіркеу (міндетті емес)
No report|Без отчёта|Есепсіз
Uploaded as a JPEG up to 2,400 px. The uploaded copy is preserved; the original stays in your photo library.|Загружается JPEG до 2400 пикселей. Загруженная копия сохраняется; исходное фото остаётся в галерее.|2400 пиксельге дейінгі JPEG жүктеледі. Жүктелген көшірме сақталады; түпнұсқа галереяда қалады.
Camera name|Название камеры|Камера атауы
Site zone|Зона объекта|Нысан аймағы
Provider / NVR|Поставщик / видеорегистратор|Жеткізуші / бейнетіркегіш
Camera web address|Адрес камеры|Камера мекенжайы
Notes|Примечания|Ескертпелер
Comment|Комментарий|Пікір
What needs to be corrected?|Что нужно исправить?|Нені түзету керек?
The reason is saved in the record history.|Причина сохраняется в истории записи.|Себеп жазба тарихында сақталады.
Save report draft|Сохранить черновик|Нобайды сақтау
Upload photo|Загрузить фото|Фото жүктеу
Save changes|Сохранить изменения|Өзгерістерді сақтау
Create request|Создать заявку|Өтінім жасау
Save|Сохранить|Сақтау
AI suggestion · confirm all facts|Предложение ИИ · проверьте все факты|ЖИ ұсынысы · барлық деректі тексеріңіз
Enter a server address like https://siteflow.example.com, without a path or password.|Введите адрес сервера, например https://siteflow.example.com, без пути и пароля.|Сервер мекенжайын жолсыз және құпиясөзсіз енгізіңіз, мысалы https://siteflow.example.com.
Use an HTTPS server for production.|Для рабочей версии используйте сервер с HTTPS.|Жұмыс нұсқасы үшін HTTPS серверін пайдаланыңыз.
This address did not return a Siteflow API response. Check the server address.|По этому адресу нет ответа API Siteflow. Проверьте адрес сервера.|Бұл мекенжайдан Siteflow API жауабы алынбады. Сервер мекенжайын тексеріңіз.
Request failed.|Не удалось выполнить запрос.|Сұрауды орындау мүмкін болмады.
Cannot reach the server. Check your connection and make sure the phone and computer are on the same Wi-Fi. Your form is still open.|Нет связи с сервером. Проверьте интернет и подключение телефона и компьютера к одной сети Wi-Fi. Форма остаётся открытой.|Серверге қосылу мүмкін емес. Интернетті және телефон мен компьютердің бір Wi-Fi желісінде екенін тексеріңіз. Пішін ашық күйде қалады.
File sharing is unavailable on this device.|Обмен файлами недоступен на этом устройстве.|Бұл құрылғыда файл бөлісу қолжетімсіз.
Share Siteflow export|Поделиться выгрузкой Siteflow|Siteflow файлын бөлісу
Director|Директор|Директор
Admin|Администратор|Әкімші
Foreman|Прораб|Құрылыс шебері
Draft|Черновик|Нобай
Submitted|На согласовании|Келісуде
Approved|Согласовано|Келісілді
Rejected|Отклонено|Қабылданбады
Accepted|Принята|Қабылданды
In procurement|Закупается|Сатып алынуда
Purchased|Закуплено|Сатып алынды
In delivery|В доставке|Жеткізілуде
Delivered|Доставлено|Жеткізілді
Closed|Закрыта|Жабылды
Normal|Обычный|Қалыпты
Urgent|Срочно|Шұғыл
Critical|Критично|Аса маңызды
Material|Материал|Материал
Tool|Инструмент|Құрал
Fuel|Топливо|Жанармай
Service|Услуга|Қызмет
Other|Другое|Басқа
Before|До работ|Жұмысқа дейін
During|Во время работ|Жұмыс кезінде
After|После работ|Жұмыстан кейін
On site|На объекте|Нысанда
Off site|Вне объекта|Нысаннан тыс
Checked out|Ушёл с объекта|Нысаннан кетті
Active|Активен|Белсенді
Completed|Выполнено|Орындалды
On track|По плану|Жоспар бойынша
At risk|Есть риск отставания|Кешігу қаупі бар
Overdue|Просрочено|Мерзімі өткен
All|Все|Барлығы
Open|Открыть|Ашу
Working|Работает|Жұмыс істеп тұр
Idle|Простой|Бос тұру
Configured|Подключена|Қосылған
Not connected|Не подключена|Қосылмаған
Pending review|Ожидает проверки|Тексеруді күтуде
Worker|Работник|Жұмысшы
Equipmentlog|Журнал техники|Техника журналы
Equipmentcheck|Прибытие / выезд техники|Техниканың келуі / кетуі
Reject|Отклонить|Қабылдамау
Photo|Фото|Фото
{count} active projects. Here’s where things stand.|Действующих объектов: {count}. Сводка на сегодня.|Белсенді нысандар: {count}. Бүгінгі мәліметтер.
{count} workers on site|Работников на объекте: {count}|Нысандағы жұмысшылар: {count}
{count} open requests|Открытых заявок: {count}|Ашық өтінімдер: {count}
{count} reports still needed|Ожидается отчётов: {count}|Күтілетін есептер: {count}
{hours} hours of equipment downtime|Простой техники: {hours} ч|Техниканың бос тұруы: {hours} сағ
{project} · needed {date}|{project} · нужно к {date}|{project} · {date} күні қажет
{hours} h worked|Отработано: {hours} ч|Жұмыс істегені: {hours} сағ
{hours} h idle|Простой: {hours} ч|Бос тұру: {hours} сағ
{worked} h worked · {idle} h idle|Работа: {worked} ч · простой: {idle} ч|Жұмыс: {worked} сағ · бос тұру: {idle} сағ
{count} workers|Работников: {count}|Жұмысшылар: {count}
In at {time}|Приход в {time}|Келген уақыты: {time}
Needed {date}|Нужно к {date}|{date} күні қажет
{name} · {date} at {time}|{name} · {date}, {time}|{name} · {date}, {time}
Confirm status: {status}?|Подтвердить статус «{status}»?|«{status}» күйін растау керек пе?
Suggested from daily report: {title}. Confirm the item, quantity and deadline before submitting.|Предложено по отчёту «{title}». Уточните наименование, количество и срок перед отправкой.|«{title}» есебі негізінде ұсынылды. Жібермес бұрын атауын, санын және мерзімін тексеріңіз.
Approved on {date} at {time}. Approver and time are saved in the record.|Согласовано {date}, {time}. Согласовавший и время сохранены в записи.|{date}, {time} келісілді. Келіскен адам мен уақыты жазбада сақталған.
Completed · plan {percent}%|Выполнено · план {percent}%|Орындалды · жоспар {percent}%
Edit record|Редактирование записи|Жазбаны өңдеу
New record|Новая запись|Жаңа жазба
pcs|шт.|дана
m|м|м
kg|кг|кг
l|л|л
m²|м²|м²
m³|м³|м³
h|ч|сағ
It|IT-специалист|IT маманы
Photo evidence|Фотоподтверждение|Фото растау
A photo is required for this action.|Для этого действия необходимо фото.|Бұл әрекет үшін фото қажет.
Equipment timeline|История работы техники|Техниканың жұмыс тарихы
Choose action|Выберите действие|Әрекетті таңдаңыз
Action|Действие|Әрекет
Record event|Зафиксировать событие|Оқиғаны тіркеу
Start|Начать работу|Жұмысты бастау
Pause|Начать перерыв|Үзілісті бастау
Resume|Возобновить работу|Жұмысты жалғастыру
Stop|Завершить работу|Жұмысты аяқтау
Arrived|На объекте, работа не начата|Нысанда, жұмыс басталмады
Paused|Перерыв|Үзіліс
Stopped|Работа завершена|Жұмыс аяқталды
Departed|Покинула объект|Нысаннан кетті
Edit employee|Редактировать сотрудника|Қызметкерді өзгерту
Disable account|Отключить учётную запись|Есептік жазбаны өшіру
Disabled|Отключён|Өшірілген
Save changes|Сохранить изменения|Өзгерістерді сақтау
Only the director can assign this role.|Только директор может назначить эту роль.|Бұл рөлді тек директор тағайындай алады.
This account is protected.|Изменение этой учётной записи запрещено.|Бұл есептік жазбаны өзгертуге тыйым салынған.
Invalid equipment transition. Refresh the session.|Недопустимое действие. Обновите данные техники.|Жарамсыз әрекет. Техника деректерін жаңартыңыз.
Load more|Загрузить ещё|Тағы жүктеу
Document register|Реестр документов|Құжаттар тізілімі
Prepared at|Сформировано|Жасалған уақыт
Records in scope|Записей в отчёте|Есептегі жазбалар
Record reference|Номер записи|Жазба нөмірі
Operational report|Производственный отчёт|Өндірістік есеп
Manual hours|Часы по ручному табелю|Қолмен енгізілген сағаттар
Company modules|Модули компании|Компания модульдері
This module is disabled.|Этот модуль отключён администратором.|Бұл модульді әкімші өшірген.
Linked account|Связанная учётная запись|Байланыстырылған есептік жазба
Close the active session before changing the assignment.|Завершите активную смену перед сменой назначения.|Тағайындауды өзгертпес бұрын белсенді ауысымды аяқтаңыз.
Recorded time|По событиям смены|Ауысым оқиғалары бойынша
Equipment session|Смена техники|Техника ауысымы
State|Состояние|Күйі
Signed in|Вход в приложение|Қолданбаға кіру
Signed out|Выход из приложения|Қолданбадан шығу
User updated|Сотрудник изменён|Қызметкер өзгертілді
Features updated|Модули компании изменены|Компания модульдері өзгертілді
Equipment check in|Техника прибыла|Техника келді
Equipment check out|Техника выехала|Техника кетті
Equipment start|Техника начала работу|Техника жұмысын бастады
Equipment pause|Перерыв техники|Техниканың үзілісі
Equipment resume|Техника возобновила работу|Техника жұмысын жалғастырды
Equipment stop|Техника завершила работу|Техника жұмысын аяқтады
Not logged|Табель не заполнен|Табель толтырылмаған
The app connection was updated. Please sign in again.|Подключение приложения обновлено. Войдите снова.|Қолданбаның қосылымы жаңартылды. Қайта кіріңіз.
This app version cannot connect. Please contact your administrator.|Не удалось настроить подключение приложения. Обратитесь к администратору.|Қолданба қосылымы бапталмады. Әкімшіге хабарласыңыз.
Sign-in is temporarily unavailable. Please try again later.|Вход временно недоступен. Попробуйте позже.|Кіру уақытша қолжетімсіз. Кейінірек қайталап көріңіз.
Use the account provided by your company administrator.|Используйте учётную запись, выданную администратором вашей компании.|Компания әкімшісі берген есептік жазбаны пайдаланыңыз.
Cannot connect right now. Check your internet connection and try again. Your form is still open.|Не удалось подключиться. Проверьте интернет и повторите попытку. Введённые данные остались в форме.|Қосылу мүмкін болмады. Интернетті тексеріп, қайталап көріңіз. Енгізілген деректер нысанда сақталды.
View photo|Посмотреть фото|Фотосуретті көру
Could not load photo. Close and try again.|Не удалось загрузить фото. Закройте и попробуйте снова.|Фотосурет жүктелмеді. Жауып, қайта көріңіз.
Specify other|Укажите свой вариант|Өз нұсқаңызды жазыңыз
Clear sky|Ясно|Ашық аспан
Cloudy|Облачно|Бұлтты
Rain|Дождь|Жаңбыр
Snow|Снег|Қар
Wind|Ветер|Жел
Fog|Туман|Тұман
Smog|Смог|Смог
Thunderstorm|Гроза|Найзағай
General worker|Разнорабочий|Қосалқы жұмысшы
Concrete worker|Бетонщик|Бетоншы
Bricklayer|Каменщик|Тас қалаушы
Electrician|Электрик|Электрик
Plumber|Сантехник|Сантехник
Welder|Сварщик|Дәнекерлеуші
Carpenter|Плотник|Ағаш ұстасы
Painter|Маляр|Сырлаушы
Equipment operator|Машинист спецтехники|Арнайы техника машинисі
Driver|Водитель|Жүргізуші
Enter a number without unnecessary leading zeros.|Введите число без лишних нулей в начале.|Алдында артық нөлдері жоқ сан енгізіңіз.
Value is outside the allowed range.|Значение вне допустимого диапазона.|Мән рұқсат етілген аралықтан тыс.
Enter a whole number.|Введите целое число.|Бүтін сан енгізіңіз.
Use at most two decimal places.|Укажите не более двух знаков после запятой.|Үтірден кейін екі таңбадан артық жазбаңыз.
Use international phone format, for example +77012345678.|Укажите телефон в международном формате, например +77012345678.|Телефонды халықаралық пішімде енгізіңіз, мысалы +77012345678.
Use a valid date in YYYY-MM-DD format.|Укажите существующую дату в формате ГГГГ-ММ-ДД.|ЖЖЖЖ-АА-КК пішімінде жарамды күнді енгізіңіз.
Working and idle hours cannot exceed 24 hours in total.|Работа и простой вместе не могут превышать 24 часа.|Жұмыс пен бос тұрудың жалпы уақыты 24 сағаттан аспауы керек.
This value is too long.|Значение слишком длинное.|Мән тым ұзын.
Previous|Назад|Артқа
Next|Далее|Келесі
This field is required.|Заполните это поле.|Бұл өрісті толтырыңыз.
`;
export const messages: Record<string, readonly [string, string]> =
  Object.fromEntries(
    rows
      .trim()
      .split("\n")
      .map((row) => {
        const [key, ru, kk] = row.split("|");
        return [key, [ru, kk] as const];
      }),
  );
const desktop = `
Site overview|Обзор объектов|Нысандарға шолу
Keep track of today’s work across your sites.|Контролируйте сегодняшние работы на объектах.|Нысандардағы бүгінгі жұмыстарды бақылаңыз.
Create report|Создать отчёт|Есеп жасау
Schedules, progress, and the people responsible.|Сроки, ход работ и ответственные.|Мерзімдер, жұмыс барысы және жауаптылар.
Review site updates and approve completed work.|Проверяйте отчёты с объектов и согласовывайте работы.|Нысан есептерін тексеріп, жұмыстарды келісіңіз.
Track requests, approvals, and deliveries.|Заявки, согласования и поставки.|Өтінімдер, келісулер және жеткізілімдер.
Attendance and working hours across your sites.|Посещаемость и рабочее время на объектах.|Нысандардағы қатысу және жұмыс уақыты.
Working hours, downtime, and operator logs.|Рабочие часы, простои и журнал операторов.|Жұмыс сағаттары, бос тұру және операторлар журналы.
Site photos, organized by project and work stage.|Фотографии по объектам и этапам работ.|Нысандар мен жұмыс кезеңдері бойынша фотолар.
Open the camera systems connected to your projects.|Доступ к камерам ваших объектов.|Нысандарыңыздың камераларына кіру.
Add camera|Добавить камеру|Камера қосу
Site briefing|Сводка по объектам|Нысандар бойынша мәлімет
A summary of your project records and outstanding issues.|Сводка по работам и нерешённым вопросам.|Жұмыстар мен шешілмеген мәселелер бойынша мәлімет.
Recent changes, submissions, and approvals.|Последние изменения, отчёты и согласования.|Соңғы өзгерістер, есептер және келісулер.
Company details, team members, and project access.|Данные компании, команда и доступ к объектам.|Компания деректері, топ және нысандарға қолжетімділік.
Bringing your sites together…|Загружаем ваши объекты…|Нысандарыңыз жүктелуде…
Daily report awaiting review|Отчёт ожидает согласования|Есеп келісуді күтуде
Demo workspace|Демонстрационное пространство|Демонстрациялық кеңістік
Company workspace|Пространство компании|Компания кеңістігі
Site assistant|Помощник руководителя|Басшы көмекшісі
Help & support|Помощь|Көмек
Open navigation|Открыть меню|Мәзірді ашу
Search this view|Поиск в этом разделе|Осы бөлімнен іздеу
Search this view…|Поиск в этом разделе…|Осы бөлімнен іздеу…
Notifications|Уведомления|Хабарландырулар
Needs your attention|Требует вашего внимания|Назарыңызды қажет етеді
You're all caught up.|Новых уведомлений нет.|Жаңа хабарландырулар жоқ.
Account menu|Меню аккаунта|Аккаунт мәзірі
Explore a demo role|Выберите роль для демоверсии|Демо нұсқа үшін рөл таңдаңыз
Demo role changed|Роль в демоверсии изменена|Демо нұсқадағы рөл өзгертілді
Select demo role|Выбрать роль в демоверсии|Демо рөлін таңдау
Sign out / create a company|Выйти / создать компанию|Шығу / компания құру
You're offline. Report drafts are saved on this device. Reconnect to submit changes.|Нет интернета. Черновики сохраняются на устройстве. Для отправки восстановите подключение.|Интернет жоқ. Нобайлар құрылғыда сақталады. Жіберу үшін қайта қосылыңыз.
Export|Выгрузить|Экспорттау
Excel workbook (.xlsx)|Таблица Excel (.xlsx)|Excel кестесі (.xlsx)
Summary|Сводка|Жиынтық
Workspace insights|Аналитика|Талдау
Site activity|Действия на объекте|Нысандағы әрекеттер
Dashboard date|Дата на панели|Панельдегі күн
Welcome to Siteflow|Добро пожаловать в Siteflow|Siteflow қолданбасына қош келдіңіз
Record details|Подробности записи|Жазба мәліметтері
Create a daily report|Создать ежедневный отчёт|Күнделікті есеп жасау
Start a new project|Создать объект|Нысан жасау
Add a team member|Добавить сотрудника|Қызметкер қосу
Connect a camera|Подключить камеру|Камераны қосу
Add to the photo journal|Добавить в фотожурнал|Фотожурналға қосу
Log equipment working hours|Внести часы работы техники|Техниканың жұмыс сағаттарын енгізу
From the first check-in to the final report.|От прихода на объект до итогового отчёта.|Нысанға келгеннен қорытынды есепке дейін.
Siteflow brings your construction sites into one shared workspace.|Siteflow объединяет ваши строительные объекты в одном рабочем пространстве.|Siteflow құрылыс нысандарыңызды бір жұмыс кеңістігіне біріктіреді.
Set up your projects|Настройте объекты|Нысандарды баптаңыз
Create a project, then add workers, equipment, and camera links.|Создайте объект, добавьте работников, технику и ссылки на камеры.|Нысан жасап, жұмысшыларды, техниканы және камера сілтемелерін қосыңыз.
Capture the day|Зафиксируйте рабочий день|Жұмыс күнін тіркеңіз
Check your crew in, record equipment hours, upload photos, and prepare a daily report.|Отмечайте приход, часы техники, загружайте фото и готовьте отчёт.|Келуді, техника сағаттарын белгілеңіз, фото жүктеп, есеп дайындаңыз.
Turn observations into action|Решайте вопросы по ходу работ|Жұмыс барысындағы мәселелерді шешіңіз
Submit purchase requests, track deliveries, and approve reports.|Подавайте заявки на закупку, отслеживайте поставки и согласовывайте отчёты.|Сатып алуға өтінім беріңіз, жеткізілімді бақылап, есептерді келісіңіз.
Keep the big picture in view|Следите за общей картиной|Жалпы жағдайды бақылаңыз
Use the overview and site briefing to review priority requests and downtime.|Проверяйте приоритетные заявки и простои в обзоре и сводке.|Басым өтінімдер мен бос тұруды шолу және мәлімет бөлімінен тексеріңіз.
This release includes the core operational workflows. Warehouse, safety, quality, finances, and live video analytics are planned for later versions.|В этой версии доступны основные рабочие процессы. Склад, безопасность, качество, финансы и видеоаналитика появятся позже.|Бұл нұсқада негізгі жұмыс үдерістері бар. Қойма, қауіпсіздік, сапа, қаржы және бейнеталдау кейін қосылады.
Saved to your workspace|Сохранено в рабочем пространстве|Жұмыс кеңістігінде сақталды
Dismiss notification|Закрыть уведомление|Хабарландыруды жабу
Your sites,|Ваши объекты,|Нысандарыңыз,
under control.|под контролем.|бақылауда.
Daily reports, site teams, and procurement.|Журнал работ, персонал и снабжение.|Жұмыс журналы, қызметкерлер және жабдықтау.
One workspace for the whole project.|Единое пространство для всего проекта.|Бүкіл жобаға ортақ кеңістік.
Create your workspace|Создайте рабочее пространство|Жұмыс кеңістігін жасаңыз
Sign in to Siteflow|Войти в Siteflow|Siteflow жүйесіне кіру
Create a company workspace to get started.|Для начала создайте пространство компании.|Бастау үшін компания кеңістігін жасаңыз.
Sign in to see what’s happening on site.|Войдите, чтобы увидеть ситуацию на объектах.|Нысандардағы жағдайды көру үшін кіріңіз.
Email address|Электронная почта|Электрондық пошта
At least 12 characters|Не менее 12 символов|Кемінде 12 таңба
Your password|Ваш пароль|Құпиясөзіңіз
Create a company workspace|Создать пространство компании|Компания кеңістігін жасау
Explore the demo workspace|Посмотреть демоверсию|Демо нұсқаны көру
Nothing here yet|Здесь пока пусто|Әзірге ештеңе жоқ
Try a different project or search, or add your first record.|Выберите другой объект, измените поиск или добавьте запись.|Басқа нысанды таңдаңыз, іздеуді өзгертіңіз немесе жазба қосыңыз.
Close dialog|Закрыть окно|Терезені жабу
Overall progress|Общий прогресс|Жалпы орындалу
Due|Срок|Мерзім
Active projects|Действующие объекты|Белсенді нысандар
All projects on track|Все объекты по плану|Барлық нысан жоспар бойынша
People on site|Люди на объекте|Нысандағы адамдар
Equipment logged|Техника в журнале|Журналдағы техника
Your next project starts here|Добавьте свой первый объект|Алғашқы нысаныңызды қосыңыз
Create a project, then add your site team and equipment.|Создайте объект, затем добавьте команду и технику.|Нысан жасап, топ пен техниканы қосыңыз.
Requests to move forward today.|Заявки, требующие решения сегодня.|Бүгін шешілуі тиіс өтінімдер.
Nothing urgent|Срочных вопросов нет|Шұғыл мәселелер жоқ
No priority requests in this view.|Приоритетных заявок в этом разделе нет.|Бұл бөлімде басым өтінімдер жоқ.
Review all requests|Посмотреть все заявки|Барлық өтінімді көру
On-site attendance|Посещаемость объекта|Нысанға қатысу
Worker check-ins over the last 7 days|Приход работников за последние 7 дней|Соңғы 7 күндегі жұмысшылардың келуі
Worker check-ins over seven days|Приход работников за 7 дней|7 күндегі жұмысшылардың келуі
Recent activity|Последние действия|Соңғы әрекеттер
Updates from your team will appear here.|Здесь появятся обновления от вашей команды.|Мұнда тобыңыздың жаңартулары көрсетіледі.
Read the site briefing|Открыть сводку по объектам|Нысандар мәліметін ашу
Reports, delays, and priorities in one place.|Отчёты, задержки и приоритеты в одном месте.|Есептер, кешігулер мен басымдықтар бір жерде.
Connected to|Подключено к|Қосылған
Qyzylorda time · UTC+5|Время Казахстана · UTC+5|Қазақстан уақыты · UTC+5
Filter by status|Фильтр по статусу|Күй бойынша сүзгі
All statuses|Все статусы|Барлық күй
List|Список|Тізім
Board|Доска|Тақта
Report date|Дата отчёта|Есеп күні
Required by|Требуется к дате|Қажет күні
Status|Статус|Күйі
Check-ins use the current server time|Приход фиксируется по времени сервера|Келу сервер уақытымен тіркеледі
Team member|Сотрудник|Қызметкер
Last check-in|Последний приход|Соңғы келуі
Hours today|Часов за сегодня|Бүгінгі сағаттар
Worker checked out|Уход работника отмечен|Жұмысшының кетуі белгіленді
Worker checked in|Приход работника отмечен|Жұмысшының келуі белгіленді
Build your site team|Добавьте команду объекта|Нысан тобын қосыңыз
Downtime|Простой|Бос тұру
Originals preserved|Оригиналы сохранены|Түпнұсқалар сақталған
Sample image|Демонстрационное фото|Үлгі фото
Progress worth documenting|Фиксируйте ход работ|Жұмыс барысын тіркеңіз
Add your first site photo, and link it to a daily report.|Добавьте первое фото объекта и прикрепите его к отчёту.|Нысанның алғашқы фотосын қосып, есепке тіркеңіз.
Connect your existing camera system with a secure NVR link. Links open in a new window; live video analytics will come in a later release.|Подключите камеры через защищённую ссылку на видеорегистратор. Ссылки открываются в новом окне; видеоаналитика появится позже.|Камераларды бейнетіркегіштің қорғалған сілтемесі арқылы қосыңыз. Сілтемелер жаңа терезеде ашылады; бейнеталдау кейін қосылады.
External camera link|Внешняя ссылка на камеру|Камераның сыртқы сілтемесі
Camera not connected|Камера не подключена|Камера қосылмаған
Connect|Подключить|Қосу
Eyes on every site|Наблюдение за объектами|Нысандарды бақылау
Add a camera link to access your existing NVR system.|Добавьте ссылку на камеру для доступа к видеорегистратору.|Бейнетіркегішке кіру үшін камера сілтемесін қосыңыз.
Workspace activity|Действия в рабочем пространстве|Жұмыс кеңістігіндегі әрекеттер
An audit trail of changes across your sites.|История изменений на ваших объектах.|Нысандарыңыздағы өзгерістер тарихы.
Your team's activity will appear here.|Здесь появятся действия вашей команды.|Мұнда тобыңыздың әрекеттері көрсетіледі.
What needs my attention today?|Что требует внимания сегодня?|Бүгін неге назар аудару керек?
What’s happening on site?|Что происходит на объектах?|Нысандарда не болып жатыр?
Choose a question to review the records from your selected projects.|Выберите вопрос для анализа данных выбранных объектов.|Таңдалған нысандардың деректерін қарау үшін сұрақ таңдаңыз.
Which projects are behind plan?|Какие объекты отстают от плана?|Қай нысандар жоспардан қалып жатыр?
Why is equipment idle?|Почему простаивает техника?|Техника неге бос тұр?
What did the team report today?|О чём сообщила команда сегодня?|Топ бүгін не туралы хабарлады?
Live, rules-based insights. Decisions and approvals stay with your team.|Сводка по данным системы. Решения и согласования остаются за вашей командой.|Жүйе деректеріне негізделген мәлімет. Шешімдер мен келісулер тобыңыздың құзырында.
Siteflow briefing|Сводка Siteflow|Siteflow мәліметтері
Suggested next step|Рекомендуемое действие|Ұсынылатын әрекет
Review critical requests with procurement and confirm delivery dates before assigning tomorrow's work.|Обсудите критические заявки со снабжением и подтвердите сроки поставки до планирования завтрашних работ.|Ертеңгі жұмысты жоспарламас бұрын аса маңызды өтінімдерді жабдықтау бөлімімен талқылап, жеткізу мерзімдерін растаңыз.
No projects are currently behind their recorded plan.|По внесённым данным отстающих объектов нет.|Енгізілген деректер бойынша жоспардан қалған нысандар жоқ.
Actual|Факт|Нақты
Planned|План|Жоспар
Progress percentages are entered by project managers. Detailed quantity-based planning is part of Version 2.|Проценты выполнения вносят руководители проектов. Детальный учёт объёмов запланирован во второй версии.|Орындалу пайызын жоба жетекшілері енгізеді. Жұмыс көлемдерін толық есепке алу екінші нұсқада жоспарланған.
No downtime has been recorded for this date.|За эту дату простои не зарегистрированы.|Бұл күнге бос тұру тіркелмеген.
Reason not specified|Причина не указана|Себебі көрсетілмеген
No reports for this date|За эту дату отчётов нет|Бұл күнге есептер жоқ
Source: records visible to your role in the selected project scope.|Источник: записи выбранных объектов, доступные вашей роли.|Дереккөз: рөліңізге қолжетімді таңдалған нысандардың жазбалары.
Your browser could not save a local draft. Keep this window open until you submit.|Браузер не смог сохранить черновик. Не закрывайте окно до отправки.|Браузер нобайды сақтай алмады. Жібергенге дейін терезені жаппаңыз.
Choose a photo smaller than 8 MB.|Выберите фото размером до 8 МБ.|8 МБ-тан кіші фото таңдаңыз.
Project / construction site|Проект / строительный объект|Жоба / құрылыс нысаны
Select a project|Выберите объект|Нысанды таңдаңыз
e.g. Riverside Residence|Например, ЖК «Самал»|Мысалы, «Самал» ТК
Short code|Код объекта|Нысан коды
Actual progress (%)|Фактическое выполнение (%)|Нақты орындалу (%)
Planned progress (%)|Плановое выполнение (%)|Жоспарлы орындалу (%)
Draft saved on this device as you type|Черновик сохраняется на устройстве при вводе|Нобай енгізу барысында құрылғыда сақталады
e.g. Electrical installation · Level 4|Например, электромонтаж · 4 этаж|Мысалы, электр монтажы · 4-қабат
Tower A · Level 4|Корпус А · 4 этаж|А корпусы · 4-қабат
Site notes — what happened today?|Заметки с объекта — что сделано сегодня?|Нысан жазбалары — бүгін не істелді?
Completed works, quantities, crew, equipment, and any problems…|Выполненные работы, объёмы, бригада, техника и проблемы…|Орындалған жұмыстар, көлемдер, бригада, техника және мәселелер…
Original site notes are preserved. You can edit the final report below.|Исходные заметки сохраняются. Итоговый отчёт можно отредактировать ниже.|Бастапқы жазбалар сақталады. Төменде қорытынды есепті өңдеуге болады.
Structure my report|Оформить отчёт|Есепті рәсімдеу
AI draft · You review every detail|Черновик ИИ · проверьте все данные|ЖИ нобайы · барлық деректі тексеріңіз
Local formatting · AI key not configured|Локальное оформление · ключ ИИ не настроен|Жергілікті рәсімдеу · ЖИ кілті бапталмаған
Rules-based draft|Черновик по правилам|Ережелер бойынша нобай
Completed works|Выполненные работы|Орындалған жұмыстар
Risks to review|Риски для проверки|Тексерілетін тәуекелдер
No risk keywords detected. Please review.|Ключевые слова риска не обнаружены. Проверьте самостоятельно.|Тәуекелдің кілт сөздері табылмады. Өзіңіз тексеріңіз.
Missing:|Не хватает:|Жетіспейді:
Suggested request:|Предложенная заявка:|Ұсынылған өтінім:
Use this draft for review|Применить черновик для проверки|Тексеру үшін нобайды қолдану
Completed works — final report|Выполненные работы — итоговый отчёт|Орындалған жұмыстар — қорытынды есеп
Workers present|Количество работников|Жұмысшылар саны
Clear, 22°C|Ясно, 22 °C|Ашық, 22 °C
Crane TC-01, 3 working hours|Кран БК-01, 3 часа работы|БК-01 краны, 3 сағат жұмыс
Cable trays: 100 m|Кабельные лотки: 100 м|Кабельдік науалар: 100 м
Problems, delays, safety & quality issues|Проблемы, задержки, безопасность и качество|Мәселелер, кешігулер, қауіпсіздік және сапа
Signed by|Подтвердил (ФИО)|Растаған (аты-жөні)
Item / service|Товар / услуга|Тауар / қызмет
e.g. Cable trays, 200 × 100 mm|Например, кабельные лотки 200 × 100 мм|Мысалы, 200 × 100 мм кабельдік науалар
Responsible procurement manager|Ответственный по снабжению|Жабдықтауға жауапты
Reason & specifications|Обоснование и характеристики|Негіздеме және сипаттамалар
Trade / specialization|Профессия / специальность|Кәсібі / мамандығы
Link to user account (optional)|Привязать аккаунт (необязательно)|Аккаунтты байланыстыру (міндетті емес)
No account linked|Аккаунт не привязан|Аккаунт байланыстырылмаған
Registration / asset number|Госномер / инвентарный номер|Мемлекеттік / түгендеу нөмірі
Assigned operator account (optional)|Аккаунт оператора (необязательно)|Оператор аккаунты (міндетті емес)
Select equipment|Выберите технику|Техниканы таңдаңыз
Date|Дата|Күні
No downtime|Без простоя|Бос тұру жоқ
Operator signature (full name)|Подтверждение оператора (ФИО)|Оператордың растауы (аты-жөні)
Record|Записать|Тіркеу
. The current time will be recorded.|. Будет зафиксировано текущее время.|. Ағымдағы уақыт тіркеледі.
Secure camera / NVR URL|Защищённая ссылка камеры / видеорегистратора|Камераның / бейнетіркегіштің қорғалған сілтемесі
Camera system|Система камер|Камералар жүйесі
Hikvision, Dahua, NVR|Hikvision, Dahua, видеорегистратор|Hikvision, Dahua, бейнетіркегіш
Use a camera login page or secure share link. Do not include passwords in the URL.|Используйте страницу входа камеры или защищённую ссылку. Не указывайте пароль в URL.|Камераның кіру бетін немесе қорғалған сілтемені пайдаланыңыз. URL ішінде құпиясөз көрсетпеңіз.
Choose a site photo|Выберите фото объекта|Нысан фотосын таңдаңыз
JPEG, PNG or WebP · Up to 8 MB|JPEG, PNG или WebP · до 8 МБ|JPEG, PNG немесе WebP · 8 МБ дейін
Photo preview|Предпросмотр фото|Фотоны алдын ала көру
Caption / work type|Подпись / вид работ|Сипаттама / жұмыс түрі
Link to daily report|Прикрепить к отчёту|Есепке тіркеу
No report linked|Без привязки к отчёту|Есепке тіркелмеген
Saved as a draft. Submit it when ready.|Будет сохранено как черновик. Отправьте, когда будет готово.|Нобай ретінде сақталады. Дайын болғанда жіберіңіз.
Changes are saved to your workspace.|Изменения сохраняются в рабочем пространстве.|Өзгерістер жұмыс кеңістігінде сақталады.
Create|Создать|Жасау
Create project|Создать объект|Нысан жасау
Create worker|Добавить работника|Жұмысшы қосу
Create equipment|Добавить технику|Техника қосу
Create camera|Добавить камеру|Камера қосу
Demonstration image. Upload site photos to preserve original evidence.|Демонстрационное изображение. Загрузите фото объекта для сохранения подтверждающих материалов.|Демонстрациялық сурет. Дәлелдемелерді сақтау үшін нысан фотоларын жүктеңіз.
Original preserved · SHA-256:|Оригинал сохранён · SHA-256:|Түпнұсқа сақталған · SHA-256:
Actual progress|Фактическое выполнение|Нақты орындалу
Planned progress|Плановое выполнение|Жоспарлы орындалу
On this project|На этом объекте|Осы нысанда
Purchase requests|Заявки на закупку|Сатып алуға өтінімдер
Team members|Сотрудники|Қызметкерлер
Equipment assets|Единицы техники|Техника бірліктері
Edit project|Редактировать объект|Нысанды өңдеу
Assigned to|Ответственный|Жауапты
Request details|Подробности заявки|Өтінім мәліметтері
No additional specifications.|Дополнительных требований нет.|Қосымша талаптар жоқ.
Not recorded|Не указано|Көрсетілмеген
Problems, delays & observations|Проблемы, задержки и замечания|Мәселелер, кешігулер және ескертулер
Rules-based|По локальным правилам|Жергілікті ережелер бойынша
Returned for correction:|Возвращено на доработку:|Түзетуге қайтарылды:
Edit report|Редактировать отчёт|Есепті өңдеу
Submit for approval|Отправить на согласование|Келісуге жіберу
Dispatch delivery|Отправить в доставку|Жеткізуге жіберу
Reason for rejection|Причина отклонения|Қабылдамау себебі
Reason for rejection / correction|Причина отклонения / доработки|Қабылдамау / түзету себебі
Suggested purchase request|Предложенная заявка на закупку|Сатып алуға ұсынылған өтінім
Review a new request|Проверить новую заявку|Жаңа өтінімді тексеру
Team discussion|Обсуждение команды|Топ талқылауы
Comment added|Комментарий добавлен|Пікір қосылды
Add a comment|Добавить комментарий|Пікір қосу
Add an update for your team…|Добавьте сообщение для команды…|Топқа хабарлама қосыңыз…
Send|Отправить|Жіберу
Company identity|Настройки компании|Компания баптаулары
Make your workspace feel like home.|Название и фирменный цвет компании.|Компания атауы мен фирмалық түсі.
Company settings saved.|Настройки компании сохранены.|Компания баптаулары сақталды.
Brand color|Фирменный цвет|Фирмалық түс
Save settings|Сохранить настройки|Баптауларды сақтау
Company data is isolated in the API. Project access is checked for every read and change.|Данные компаний изолированы. Доступ к объектам проверяется при каждом чтении и изменении.|Компания деректері оқшауланған. Нысанға қолжетімділік әр оқу және өзгерту кезінде тексеріледі.
Your team|Ваша команда|Тобыңыз
People and permissions in this company.|Сотрудники и права доступа компании.|Компания қызметкерлері мен қолжетімділік құқықтары.
Add team member|Добавить сотрудника|Қызметкер қосу
Team member created. Share credentials securely.|Сотрудник добавлен. Передайте данные для входа безопасным способом.|Қызметкер қосылды. Кіру деректерін қауіпсіз жолмен беріңіз.
Temporary password (12+ characters)|Временный пароль (от 12 символов)|Уақытша құпиясөз (кемінде 12 таңба)
Role|Роль|Рөл
Assigned projects|Назначенные объекты|Бекітілген нысандар
Create account|Создать аккаунт|Аккаунт жасау
WORKSPACE|РАБОЧЕЕ ПРОСТРАНСТВО|ЖҰМЫС КЕҢІСТІГІ
TOOLS|ИНСТРУМЕНТЫ|ҚҰРАЛДАР
YOUR SITE BRIEFING|СВОДКА ПО ОБЪЕКТАМ|НЫСАНДАР БОЙЫНША МӘЛІМЕТ
`;
for (const row of desktop.trim().split("\n")) {
  const [key, ru, kk] = row.split("|");
  messages[key] = [ru, kk];
}
const server = `
Cross-origin requests are not allowed.|Запросы с другого сайта запрещены.|Басқа сайттан сұрауларға рұқсат жоқ.
Invalid origin.|Недопустимый источник запроса.|Сұрау көзі жарамсыз.
Too many attempts. Please try again later.|Слишком много попыток. Повторите позже.|Әрекет саны тым көп. Кейінірек қайталаңыз.
Demo access is disabled.|Доступ к демоверсии отключён.|Демо нұсқаға кіру өшірілген.
Demo account unavailable.|Демонстрационный аккаунт недоступен.|Демо аккаунт қолжетімсіз.
Email or password is incorrect.|Неверная почта или пароль.|Пошта немесе құпиясөз қате.
An account with that email already exists.|Аккаунт с такой почтой уже существует.|Бұл поштаға тіркелген аккаунт бар.
Please sign in to continue.|Войдите, чтобы продолжить.|Жалғастыру үшін кіріңіз.
Your session has expired. Please sign in again.|Сеанс истёк. Войдите снова.|Сеанс аяқталды. Қайта кіріңіз.
Record not found.|Запись не найдена.|Жазба табылмады.
Your role does not have permission for this action.|У вашей роли нет прав на это действие.|Рөліңізге бұл әрекетке рұқсат берілмеген.
This record changed. Refresh and try again.|Запись изменена. Обновите данные и повторите.|Жазба өзгерген. Деректерді жаңартып, қайталаңыз.
That email is already registered.|Эта почта уже зарегистрирована.|Бұл пошта тіркелген.
Unknown record type.|Неизвестный тип записи.|Жазба түрі белгісіз.
Assigned user must belong to this project.|Пользователь должен иметь доступ к этому объекту.|Пайдаланушының осы нысанға қолжетімділігі болуы тиіс.
Request must belong to the selected project.|Заявка должна относиться к выбранному объекту.|Өтінім таңдалған нысанға тиесілі болуы тиіс.
Assistant draft does not match these original notes.|Черновик помощника не соответствует исходным заметкам.|Көмекші нобайы бастапқы жазбаларға сәйкес келмейді.
Report must belong to this project.|Отчёт должен относиться к этому объекту.|Есеп осы нысанға тиесілі болуы тиіс.
Upload a JPEG, PNG, or WebP image.|Загрузите изображение JPEG, PNG или WebP.|JPEG, PNG немесе WebP суретін жүктеңіз.
Photo must be smaller than 8 MB.|Фото должно быть меньше 8 МБ.|Фото 8 МБ-тан кіші болуы тиіс.
The image could not be read.|Не удалось прочитать изображение.|Суретті оқу мүмкін болмады.
Unsupported image format.|Неподдерживаемый формат изображения.|Сурет пішімі қолдау таппайды.
This record is immutable.|Эту запись нельзя изменять.|Бұл жазбаны өзгертуге болмайды.
Only draft or rejected reports can be edited.|Изменять можно только черновики и отклонённые отчёты.|Тек нобайлар мен қабылданбаған есептерді өңдеуге болады.
Only the report author can edit it.|Редактировать отчёт может только его автор.|Есепті тек авторы өңдей алады.
Approved purchase request contents cannot be changed.|Содержание согласованной заявки менять нельзя.|Келісілген өтінімнің мазмұнын өзгертуге болмайды.
Original site notes cannot be changed. Edit the final report instead.|Исходные заметки менять нельзя. Отредактируйте итоговый отчёт.|Бастапқы жазбаларды өзгертуге болмайды. Қорытынды есепті өңдеңіз.
That procurement transition is not allowed.|Такой переход статуса заявки недопустим.|Өтінім күйін осылай өзгертуге болмайды.
That report transition is not allowed.|Такой переход статуса отчёта недопустим.|Есеп күйін осылай өзгертуге болмайды.
Only the author can submit this report.|Отправить отчёт может только его автор.|Есепті тек авторы жібере алады.
Status changes are not supported for this record.|Для этой записи смена статуса недоступна.|Бұл жазбаның күйін өзгерту қолжетімсіз.
Operators can only check themselves in or out.|Оператор может отмечать только свой приход и уход.|Оператор тек өзінің келуі мен кетуін белгілей алады.
This worker is already checked in.|Приход этого работника уже отмечен.|Бұл жұмысшының келуі белгіленген.
No open attendance record.|Нет открытой записи посещаемости.|Қатысудың ашық жазбасы жоқ.
Choose check_in or check_out.|Выберите приход или уход.|Келуді немесе кетуді таңдаңыз.
Working and idle hours cannot exceed 24 hours.|Сумма рабочих часов и простоя не может превышать 24 часа.|Жұмыс пен бос тұрудың жалпы уақыты 24 сағаттан аспауы тиіс.
A downtime reason is required.|Укажите причину простоя.|Бос тұру себебін көрсетіңіз.
Only the assigned operator may log this equipment.|Вносить часы может только назначенный оператор.|Сағаттарды тек бекітілген оператор енгізе алады.
A log already exists for this equipment and date.|Для этой техники за указанную дату уже есть запись.|Бұл техника мен күнге жазба бар.
Only the assigned operator may check this equipment.|Отметить прибытие или выезд может только назначенный оператор.|Келу немесе кетуді тек бекітілген оператор белгілей алады.
Equipment is already on site.|Прибытие техники уже отмечено.|Техниканың келуі белгіленген.
No open equipment session.|Нет открытой записи прибытия техники.|Техниканың келуі туралы ашық жазба жоқ.
Original not available for this sample.|Для демонстрационного фото оригинал недоступен.|Үлгі фотоның түпнұсқасы қолжетімсіз.
Endpoint not found.|Запрошенный ресурс не найден.|Сұралған ресурс табылмады.
Something went wrong. Please try again.|Произошла ошибка. Повторите попытку.|Қате болды. Қайталап көріңіз.
Report assistant is unavailable. Your original notes are safe; please try again.|Помощник недоступен. Исходные заметки сохранены; повторите попытку.|Көмекші қолжетімсіз. Бастапқы жазбалар сақталған; қайталап көріңіз.
The assistant could not produce a draft. Please review your notes.|Помощник не смог подготовить черновик. Проверьте заметки.|Көмекші нобай дайындай алмады. Жазбаларды тексеріңіз.
The assistant returned an invalid draft. Your original report was preserved.|Помощник вернул некорректный черновик. Исходный отчёт сохранён.|Көмекші жарамсыз нобай қайтарды. Бастапқы есеп сақталған.
Not specified.|Не указано.|Көрсетілмеген.
{count} workers reported.|Указано работников: {count}.|Көрсетілген жұмысшылар: {count}.
A material shortage was mentioned.|В заметках указана нехватка материалов.|Жазбаларда материал тапшылығы көрсетілген.
A delay or equipment downtime was mentioned.|В заметках указана задержка или простой техники.|Жазбаларда кідіріс немесе техниканың бос тұруы көрсетілген.
No problem keywords detected; review the original notes.|Ключевые слова проблем не обнаружены; проверьте исходные заметки.|Мәселелердің кілт сөздері табылмады; бастапқы жазбаларды тексеріңіз.
Potential material-related delay; confirm the item and available stock.|Возможна задержка из-за материалов; уточните наименование и остатки.|Материалдарға байланысты кідіріс болуы мүмкін; атауы мен қорын нақтылаңыз.
Potential schedule impact from downtime; verify hours and cause.|Простой может повлиять на сроки; проверьте часы и причину.|Бос тұру мерзімге әсер етуі мүмкін; сағаттар мен себебін тексеріңіз.
Confirm the shortage and review a purchase request.|Подтвердите нехватку и рассмотрите заявку на закупку.|Тапшылықты растап, сатып алу өтінімін қарастырыңыз.
Confirm quantities, work zone, and any missing information.|Уточните объёмы, зону работ и недостающие данные.|Көлемдерді, жұмыс аймағын және жетіспейтін деректерді нақтылаңыз.
Worker count|Количество работников|Жұмысшылар саны
Material shortage reported — confirm item and quantity|Нехватка материалов — уточните наименование и количество|Материал тапшылығы — атауы мен санын нақтылаңыз
Invalid value.|Проверьте значение.|Мәнін тексеріңіз.
Required field.|Обязательное поле.|Міндетті өріс.
Minimum: {value}.|Минимум: {value}.|Ең азы: {value}.
Maximum: {value}.|Максимум: {value}.|Ең көбі: {value}.
Use a date in YYYY-MM-DD format.|Укажите дату в формате ГГГГ-ММ-ДД.|Күнді ЖЖЖЖ-АА-КК пішімінде көрсетіңіз.
Enter a valid email address.|Укажите корректную электронную почту.|Дұрыс электрондық поштаны енгізіңіз.
Use an HTTP(S) link without embedded passwords.|Укажите HTTP(S)-ссылку без пароля внутри.|Ішінде құпиясөз жоқ HTTP(S) сілтемесін көрсетіңіз.
Title|Название|Атауы
Name|Имя / название|Аты / атауы
Code|Код|Код
Zone|Зона|Аймақ
Raw text|Исходные заметки|Бастапқы жазбалар
Problems|Проблемы|Мәселелер
Signature|Подтвердил|Растаған
Manager|Руководитель|Жетекші
End date|Срок завершения|Аяқтау мерзімі
Progress|Выполнение|Орындалу
Budget|Бюджет|Бюджет
Deadline|Срок|Мерзім
Phone|Телефон|Телефон
Trade|Специальность|Мамандығы
Plate|Госномер|Мемлекеттік нөмір
Url|Ссылка|Сілтеме
Provider|Поставщик|Жеткізуші
Body|Текст|Мәтін
Caption|Подпись к фото|Фото сипаттамасы
Stage|Этап|Кезең
Reason|Причина|Себеп
Project id|Объект|Нысан
Equipment id|Техника|Техника
Worker id|Работник|Жұмысшы
Report id|Отчёт|Есеп
Attendance|Табель|Табель
Equipment log|Журнал техники|Техника журналы
Equipment check|Прибытие / выезд техники|Техниканың келуі / кетуі
Check in|Приход|Келу
Check out|Уход|Кету
Approved by|Согласовал|Келіскен
Approved at|Дата согласования|Келісілген күні
No records in the selected scope.|В выбранном разделе записей нет.|Таңдалған бөлімде жазбалар жоқ.
{kind} report · {date}|{kind} · {date}|{kind} · {date}
`;
for (const row of server.trim().split("\n")) {
  const [key, ru, kk] = row.split("|");
  messages[key] = [ru, kk];
}
const additional = `
Status updated: {status}|Статус изменён: {status}|Күйі өзгертілді: {status}
Delivery updated|Доставка обновлена|Жеткізу жаңартылды
Equipment logged today|Учтённая техника|Есепке алынған техника
days|дн.|күн
kg|кг|кг
A fresh start|Начните с первого события|Алғашқы оқиғадан бастаңыз
Original notes are immutable. Create a new report for different notes.|Исходные заметки неизменяемы. Создайте новый отчёт для других заметок.|Бастапқы жазбалар өзгертілмейді. Басқа жазбалар үшін жаңа есеп құрыңыз.
CONSTRUCTION MANAGEMENT|УПРАВЛЕНИЕ СТРОИТЕЛЬСТВОМ|ҚҰРЫЛЫСТЫ БАСҚАРУ
THE DIGITAL CONTROL CENTER FOR CONSTRUCTION|ЦИФРОВОЙ ЦЕНТР УПРАВЛЕНИЯ СТРОЙКОЙ|ҚҰРЫЛЫСТЫ БАСҚАРУДЫҢ ЦИФРЛЫҚ ОРТАЛЫҒЫ
WELCOME TO SITEFLOW|ДОБРО ПОЖАЛОВАТЬ В SITEFLOW|SITEFLOW-ҒА ҚОШ КЕЛДІҢІЗ
{count} behind plan|Отстают от плана: {count}|Жоспардан артта қалғаны: {count}
{count} check-ins today|Приходов за сегодня: {count}|Бүгінгі келулер: {count}
{count} hours of downtime|Простой: {count} ч|Бос тұру: {count} сағ
{count} need attention|Требуют внимания: {count}|Назар аударуды қажет етеді: {count}
{count} on site|На объекте: {count}|Нысанда: {count}
complete|выполнено|орындалды
Due {date}|Срок: {date}|Мерзімі: {date}
Needed {date}|Требуется к {date}|{date} дейін қажет
{submitted} of {total} sites submitted a daily report.|Сдали отчёт: {submitted} из {total} объектов.|Есеп тапсырғаны: {total} нысанның {submitted}.
checked in on {date}|отмечено за {date}|{date} күні белгіленді
{count} projects|Объектов: {count}|Нысандар: {count}
{count} reports|Отчётов: {count}|Есептер: {count}
{count} requests|Заявок: {count}|Өтінімдер: {count}
{count} people in your team|Работников в команде: {count}|Топтағы жұмысшылар: {count}
{count} equipment assets|Единиц техники: {count}|Техника саны: {count}
{count} photos · A visual record of every milestone|Фото: {count} · История этапов строительства|Фото: {count} · Құрылыс кезеңдерінің тарихы
Open purchase requests: {count}. Urgent or critical: {urgent}.|Открытых заявок на выбранных объектах: {count}. Срочных или критичных: {urgent}.|Таңдалған нысандардағы ашық өтінімдер: {count}. Шұғыл немесе аса маңызды: {urgent}.
{count} projects need a schedule review.|Требуют пересмотра графика: {count} объектов.|Кестесін қайта қарау қажет нысандар: {count}.
Actual {actual}% · Planned {planned}%|Факт: {actual}% · План: {planned}%|Нақты: {actual}% · Жоспар: {planned}%
{hours} idle hours were recorded on {date}.|За {date} зафиксирован простой: {hours} ч.|{date} күні тіркелген бос тұру: {hours} сағ.
{action}: {name}. The current time will be recorded.|{action}: {name}. Будет записано текущее время.|{action}: {name}. Ағымдағы уақыт жазылады.
Draft and recommendations|Черновик и рекомендации|Нобай мен ұсыныстар
Approved {date}, {time}|Согласовано {date}, {time}|Келісілді: {date}, {time}
{priority} purchase request · due {date}|Заявка: {priority} · Срок: {date}|Өтінім: {priority} · Мерзімі: {date}
Create project|Создать объект|Нысан құру
Create request|Создать заявку|Өтінім құру
Create worker|Добавить работника|Жұмысшы қосу
Create equipment|Добавить технику|Техника қосу
Create camera|Добавить камеру|Камера қосу
Create equipment log|Записать часы техники|Техника сағаттарын жазу
AI-generated draft|Черновик ИИ|ЖИ нобайы
e.g. RVR|Например, ЖК-1|Мысалы, ТК-1
Site notes|Заметки с объекта|Нысандағы жазбалар
Original notes cannot be changed.|Исходные заметки менять нельзя.|Бастапқы жазбаларды өзгертуге болмайды.
Value|Значение|Мәні
Planned|План|Жоспар
Responsible|Ответственный|Жауапты
Working hours|Рабочие часы|Жұмыс сағаттары
Idle hours|Часы простоя|Бос тұру сағаттары
User created|Пользователь добавлен|Пайдаланушы қосылды
Company updated|Компания обновлена|Компания жаңартылды
Worker checked in|Приход работника отмечен|Жұмысшының келуі белгіленді
Worker checked out|Уход работника отмечен|Жұмысшының кетуі белгіленді
Equipment logged|Часы техники записаны|Техника сағаттары жазылды
Equipment checked in|Прибытие техники отмечено|Техниканың келуі белгіленді
Equipment checked out|Выезд техники отмечен|Техниканың кетуі белгіленді
Report draft generated|Черновик отчёта подготовлен|Есеп нобайы дайындалды
Project created|Объект создан|Нысан құрылды
Report created|Отчёт создан|Есеп құрылды
Request created|Заявка создана|Өтінім құрылды
Worker created|Работник добавлен|Жұмысшы қосылды
Equipment created|Техника добавлена|Техника қосылды
Camera created|Камера добавлена|Камера қосылды
Photo created|Фото добавлено|Фото қосылды
Comment created|Комментарий добавлен|Пікір қосылды
Project updated|Объект обновлён|Нысан жаңартылды
Report updated|Отчёт обновлён|Есеп жаңартылды
Request updated|Заявка обновлена|Өтінім жаңартылды
Worker updated|Работник обновлён|Жұмысшы жаңартылды
Equipment updated|Техника обновлена|Техника жаңартылды
Camera updated|Камера обновлена|Камера жаңартылды
Report submitted|Отчёт отправлен|Есеп жіберілді
Report approved|Отчёт согласован|Есеп келісілді
Report rejected|Отчёт отклонён|Есеп қабылданбады
Request accepted|Заявка принята|Өтінім қабылданды
Request approved|Заявка согласована|Өтінім келісілді
Request in procurement|Заявка в закупке|Өтінім сатып алынуда
Request purchased|Закупка выполнена|Сатып алу орындалды
Request in delivery|Заявка в доставке|Өтінім жеткізілуде
Request delivered|Заявка доставлена|Өтінім жеткізілді
Request closed|Заявка закрыта|Өтінім жабылды
Request rejected|Заявка отклонена|Өтінім қабылданбады
`;
for (const row of additional.trim().split("\n")) {
  const [key, ru, kk] = row.split("|");
  messages[key] = [ru, kk];
}
for (const line of `
Required|Обязательно|Міндетті
Optional|Необязательно|Міндетті емес
Required fields must be completed. Optional fields can be skipped.|Обязательные поля нужно заполнить. Необязательные можно пропустить.|Міндетті өрістерді толтыру керек. Міндетті емес өрістерді өткізіп жіберуге болады.
All fields are required.|Все поля обязательны.|Барлық өрістер міндетті.
Photos are compressed to at most 1.5 MB. The original stays in your photo library.|Фото сжимается до 1,5 МБ. Оригинал остаётся в галерее телефона.|Фото 1,5 МБ-қа дейін сығылады. Түпнұсқа телефон галереясында қалады.
JPEG, PNG or WebP · Stored photo up to 1.5 MB|JPEG, PNG или WebP · Сохранённое фото до 1,5 МБ|JPEG, PNG немесе WebP · Сақталған фото 1,5 МБ-қа дейін
Photo storage is unavailable. Your action was not saved; please try again.|Хранилище фото недоступно. Действие не сохранено; попробуйте ещё раз.|Фото қоймасы қолжетімсіз. Әрекет сақталмады; қайта көріңіз.
Choose a photo smaller than 12 MB. It will be compressed to 1.5 MB.|Выберите фото до 12 МБ. Оно будет сжато до 1,5 МБ.|12 МБ-тан кіші фото таңдаңыз. Ол 1,5 МБ-қа дейін сығылады.
Photo could not be reduced to 1.5 MB. Choose a smaller image.|Не удалось сжать фото до 1,5 МБ. Выберите меньшее изображение.|Фотоны 1,5 МБ-қа дейін сығу мүмкін болмады. Кішірек сурет таңдаңыз.
Photo exceeds 1.5 MB. Ask your administrator to migrate older photos.|Фото превышает 1,5 МБ. Попросите администратора перенести старые фото.|Фото 1,5 МБ-тан асады. Әкімшіден ескі фотоларды көшіруді сұраңыз.
`
  .trim()
  .split("\n")) {
  const [key, ru, kk] = line.split("|");
  messages[key] = [ru, kk];
}

for (const line of `
Notes for AI analysis|Заметки для анализа ИИ|ЖИ талдауына арналған жазбалар
What was completed? How many people worked? What materials and equipment were used?|Что выполнено? Сколько людей работало? Какие материалы и техника использовались?|Не орындалды? Қанша адам жұмыс істеді? Қандай материалдар мен техника қолданылды?
Production journal|Журнал производства работ|Жұмыс өндірісі журналы
Check the AI suggestions against the site notes before saving.|Перед сохранением проверьте предложения ИИ по исходным заметкам.|Сақтамас бұрын ЖИ ұсыныстарын бастапқы жазбалармен салыстырыңыз.
Work description and conditions|Описание работ и условия|Жұмыс сипаттамасы және жағдайлар
Unit of measure|Единица измерения|Өлшем бірлігі
Completed quantity|Выполненный объём|Орындалған көлем
Crew and foreman|Бригада и прораб|Бригада және прораб
Materials and quality|Материалы и качество|Материалдар мен сапа
Supervising technical staff|Технический надзор|Техникалық қадағалау
Inspection remarks|Замечания контролирующих лиц|Бақылаушылардың ескертулері
Worker account created|Аккаунт работника создан|Жұмысшы аккаунты жасалды
Give these credentials to the worker securely. The password is shown only once.|Передайте данные работнику безопасным способом. Пароль показывается только один раз.|Деректерді жұмысшыға қауіпсіз түрде беріңіз. Құпиясөз тек бір рет көрсетіледі.
Temporary password|Временный пароль|Уақытша құпиясөз
Worker email for sign-in|Почта работника для входа|Жұмысшының кіру поштасы
A sign-in account and one-time password will be created when you save.|После сохранения будут созданы аккаунт и временный пароль.|Сақтағаннан кейін аккаунт пен уақытша құпиясөз жасалады.
Task title|Название задачи|Тапсырма атауы
Start date · YYYY-MM-DD|Дата начала · ГГГГ-ММ-ДД|Басталу күні · ЖЖЖЖ-АА-КК
End date · YYYY-MM-DD|Дата окончания · ГГГГ-ММ-ДД|Аяқталу күні · ЖЖЖЖ-АА-КК
Start date|Дата начала|Басталу күні
End date|Дата окончания|Аяқталу күні
Progress %|Прогресс, %|Орындалуы, %
Task type|Тип задачи|Тапсырма түрі
Task|Задача|Тапсырма
Milestone|Контрольная точка|Бақылау нүктесі
Project Gantt chart|Диаграмма Ганта по объекту|Нысанның Гант диаграммасы
Add schedule task|Добавить задачу в график|Кестеге тапсырма қосу
Tasks, dates, milestones and actual progress|Задачи, сроки, контрольные точки и фактический прогресс|Тапсырмалар, мерзімдер, бақылау нүктелері және нақты ілгерілеу
Add tasks to build the timeline.|Добавьте задачи, чтобы построить график.|Уақыт кестесін құру үшін тапсырмалар қосыңыз.
Approved daily reports form the journal for this project.|Журнал по объекту формируется из утверждённых дневных отчётов.|Нысан журналы бекітілген күнделікті есептерден құралады.
No approved journal entries yet.|Утверждённых записей журнала пока нет.|Әзірге бекітілген журнал жазбалары жоқ.
Change your temporary password|Смените временный пароль|Уақытша құпиясөзді өзгертіңіз
Change your temporary password to use the app.|Для работы в приложении смените временный пароль.|Қолданбаны пайдалану үшін уақытша құпиясөзді өзгертіңіз.
Change password|Сменить пароль|Құпиясөзді өзгерту
Current password|Текущий пароль|Қазіргі құпиясөз
New password · at least 12 characters|Новый пароль · не менее 12 символов|Жаңа құпиясөз · кемінде 12 таңба
Save password|Сохранить пароль|Құпиясөзді сақтау
Password changed.|Пароль изменён.|Құпиясөз өзгертілді.
Change your temporary password to continue.|Смените временный пароль, чтобы продолжить.|Жалғастыру үшін уақытша құпиясөзді өзгертіңіз.
Current password is incorrect.|Текущий пароль неверен.|Қазіргі құпиясөз қате.
Choose a different password.|Выберите другой пароль.|Басқа құпиясөз таңдаңыз.
An email is required to create the worker account.|Для создания аккаунта работника нужна почта.|Жұмысшы аккаунтын жасау үшін пошта қажет.
That email is already registered.|Эта почта уже зарегистрирована.|Бұл пошта тіркелген.
End date must be on or after start date.|Дата окончания не может быть раньше даты начала.|Аяқталу күні басталу күнінен ерте болмауы керек.
Task end date cannot be before its start date.|Дата окончания задачи не может быть раньше даты начала.|Тапсырманың аяқталу күні басталу күнінен ерте болмауы керек.
Worker account created|Аккаунт работника создан|Жұмысшы аккаунты жасалды
Password changed|Пароль изменён|Құпиясөз өзгертілді
Enter a valid completed quantity.|Укажите корректный выполненный объём.|Орындалған көлемді дұрыс енгізіңіз.
Choose a project for the production journal.|Выберите объект для журнала производства.|Жұмыс өндірісі журналы үшін нысанды таңдаңыз.
No.|№|№
Download PDF|Скачать PDF|PDF жүктеп алу
Download Excel|Скачать Excel|Excel жүктеп алу
Task created|Задача создана|Тапсырма жасалды
Task updated|Задача обновлена|Тапсырма жаңартылды
Create task|Создать задачу|Тапсырма жасау
` .trim().split("\n")) {
  const [key, ru, kk] = line.split("|");
  messages[key] = [ru, kk];
}

export function translate(
  language: Language | "en",
  source: string,
  params: Params = {},
): string {
  const key = source.replace(/\s+/g, " ").trim();
  const entry = messages[key];
  const result =
    language === "en" ? source : (entry?.[language === "kk" ? 1 : 0] ?? source);
  return result.replace(/\{(\w+)\}/g, (match, name) =>
    params[name] === undefined ? match : String(params[name]),
  );
}
export const formatMoney = (value: number, language: Language) =>
  new Intl.NumberFormat(localeFor(language), {
    style: "currency",
    currency: "KZT",
    maximumFractionDigits: 0,
  }).format(value);
export const formatNumber = (value: number, language: Language) =>
  new Intl.NumberFormat(localeFor(language), {
    maximumFractionDigits: 2,
  }).format(value);
