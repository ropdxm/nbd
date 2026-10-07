# Развёртывание Siteflow на VPS

Рекомендуемый старт: Hetzner Cloud, Ubuntu 24.04, 2 vCPU и 4 ГБ RAM. Подойдёт и VPS другого провайдера с такими ресурсами. Сервер и домен вы приобретаете самостоятельно. Этот комплект ещё не развёрнут в интернете.

## Что запускается

- `app`: Node.js 24, API и готовая веб-версия на одном домене.
- `proxy`: Caddy, автоматическое получение и продление HTTPS-сертификата.
- `backups`: ежедневная проверенная копия SQLite, последние 14 копий.

База SQLite находится в постоянном Docker volume `siteflow_app-data`. Фотографии хранятся в приватном Supabase Storage; в SQLite остаются ссылки и метаданные. Настройка и ограничения описаны в [руководстве Supabase](supabase.md). Отдельный сервер PostgreSQL этому приложению сейчас не требуется. Запускайте один экземпляр API: эта конфигурация рассчитана на один VPS, без высокой доступности. Размер диска выбирайте с учётом базы и 14 резервных копий. Для облачных фото нужна отдельная резервная копия объектов.

## 1. Подготовить сервер и домен

1. Создайте VPS, настройте SSH-ключ и сохраните доступ к серверу.
2. Добавьте DNS-запись A, например `app.example.com`, на публичный IPv4 VPS. Если добавляете AAAA, IPv6 тоже должен вести на этот сервер.
3. Разрешите входящие TCP 80 и 443, UDP 443; SSH разрешите со своего IP. Порт 4173 наружу не открывайте.
4. Установите Docker Engine и Compose plugin по [официальной инструкции для Ubuntu](https://docs.docker.com/engine/install/ubuntu/). Команды ниже предполагают пользователя с доступом к Docker.

## 2. Загрузить проект

Из PowerShell на своём ПК (замените `USER` и `VPS_IP`):

```powershell
scp artifacts/siteflow-server.tar.gz USER@VPS_IP:~/siteflow-server.tar.gz
ssh USER@VPS_IP
```

Дальше команды выполняются на VPS:

```bash
mkdir -p ~/siteflow
tar -xzf ~/siteflow-server.tar.gz -C ~/siteflow
cd ~/siteflow
cp .env.production.example .env
chmod 600 .env
nano .env
```

Укажите `SITE_DOMAIN=app.example.com` — ваш настоящий домен, без `https://` и пути. Также укажите `SUPABASE_URL`, серверный `SUPABASE_SECRET_KEY` и `PHOTO_STORAGE=supabase`; ключ берите из Settings → API Keys проекта Supabase. Для сводки отчёта через DeepSeek установите `AI_PROVIDER=deepseek`, `DEEPSEEK_API_KEY` и `DEEPSEEK_MODEL=deepseek-flash`. Возможен также OpenAI (`AI_PROVIDER=openai`, `OPENAI_API_KEY`). Ключи хранятся только на сервере. Без ключа обработка отчётов использует локальные правила.

## 3. Запустить

```bash
docker compose config --quiet
docker compose up -d --build
docker compose exec app node scripts/setup-supabase.mjs
docker compose ps
docker compose logs --tail=100 app proxy backups
curl --fail https://app.example.com/api/health
```

Ожидаемый ответ проверки: `{"status":"ok"}`. Откройте `https://app.example.com`, создайте компанию и учётную запись директора. Затем добавьте сотрудников и назначьте объекты. Демопользователей в новой базе нет. Боевой сервер откажется стартовать с демобазой.

Проверьте вход, создание объекта, добавление сотрудника, фотоотметку и скачивание PDF/Excel. Повторите вход с телефона через мобильный интернет. После `docker compose restart app` данные должны сохраниться.

## 4. Мобильное приложение

Серверный архив содержит веб-приложение и API. Мобильные исходники остаются в папке `mobile` на вашем ПК. Адрес задаётся при сборке: сотруднику вводить его не нужно. APK с профилем `preview` и магазинная сборка требуют реальный HTTPS-адрес.

Для Android APK на ПК, после запуска сервера:

```powershell
cd mobile
$env:EXPO_PUBLIC_API_URL = "https://app.example.com"
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://app.example.com --visibility plaintext
npx eas-cli@latest build --platform android --profile preview
```

Если переменная уже существует, обновите её в настройках проекта Expo. Для профиля `production` задайте ту же переменную в окружении `production`. Переменная содержит публичный адрес, а не секрет. Сохраните `APP_VARIANT=production` в профилях `preview` и `production`; отсутствие HTTPS-адреса намеренно блокирует клиентскую сборку.

На iPhone нужна подписанная сборка с Apple Developer/TestFlight или соответствующим внутренним распространением. Expo Go остаётся способом разработки. После установки APK и запуска VPS компьютер разработчика можно выключить: клиент подключается напрямую к VPS.

## Обновление

Перед заменой исходников сделайте копию базы:

```bash
docker compose exec backups node scripts/backup-db.mjs
```

Загрузите новый архив, распакуйте в ту же папку и выполните `docker compose up -d --build`. Сохраните `.env` и Docker volumes. **Не используйте `docker compose down -v`: эта команда удалит данные.** Сохраняйте предыдущий архив для возврата версии; изменения схемы базы могут требовать восстановления соответствующей копии.

## Резервные копии и восстановление

Копии создаются при запуске сервиса `backups` и каждые 24 часа, целостность проверяется перед сохранением. Посмотреть их:

```bash
docker compose exec backups ls -lh /backups
```

Скопируйте выбранный файл с VPS в отдельное защищённое хранилище. Копии на том же VPS не защищают от потери сервера:

```bash
docker compose cp backups:/backups/siteflow-TIMESTAMP.db ./siteflow-backup.db
```

Затем скачайте `siteflow-backup.db` через `scp` на другой компьютер. Копия содержит данные компании, ссылки на фотографии и сессии; ограничьте к ней доступ. Файлы Supabase Storage в неё не входят: копируйте их отдельно во внешнее хранилище.

Для восстановления выбранной копии из `/backups` (имя берите из списка выше):

```bash
docker compose stop app backups
docker compose run --rm --no-deps --user root --entrypoint sh backups -c 'cp /data/siteflow.db /data/siteflow.before-restore.db && rm -f /data/siteflow.db-wal /data/siteflow.db-shm && cp /backups/siteflow-TIMESTAMP.db /data/siteflow.db && chown node:node /data/siteflow.db'
docker compose up -d app backups
curl --fail https://app.example.com/api/health
```

Восстановление заменяет текущую базу. Перед ним сохраните свежую копию вне VPS; проверьте выбранный файл на тестовом сервере. Останавливайте одновременно приложение и сервис копирования, чтобы они не использовали базу в момент замены.

## Диагностика

- HTTPS не открывается: проверьте DNS, доступность портов 80/443 и `docker compose logs proxy`.
- Приложение недоступно: `docker compose ps`, `docker compose logs app`.
- Ошибка копирования: `docker compose logs backups`, свободное место `df -h`.
- Забытый пароль: автоматическое восстановление по почте пока не реализовано; не обещайте клиенту этот сценарий.

Сборка веба и тесты проверяются локально. Полный запуск Linux-контейнеров, выдачу HTTPS-сертификата и восстановление на VPS необходимо проверить после развёртывания: Docker Engine на текущем ПК не запущен.
