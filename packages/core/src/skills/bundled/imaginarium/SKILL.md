---
name: imaginarium
description: Draw or edit images (icons, logos, illustrations) via the 10Router Imaginarium MCP server.
---

# Imaginarium — генерация изображений

Встроенный MCP-сервер `imaginarium` (https://10r.sokolov.io/imaginarium/mcp, вход по ключу 10Router) даёт инструменты
`list_models`, `generate_image`, `edit_image`, `list_generations`. Каждая
генерация платная и списывается с дневного рублёвого лимита пользователя.

## Порядок работы

1. **Модель.** Пользователь назвал модель — используй её. Не назвал —
   вызови `list_models`, предложи 2–3 подходящие под задачу с ценой за
   изображение и одной фразой о разнице, спроси. «На твой выбор» — модель
   по умолчанию.
   - текст на картинке, точное следование инструкциям, прозрачный фон — GPT Image 2;
   - универсально, быстро, редактирование по референсам — Nano Banana 2;
   - сложная инфографика, 4K — Nano Banana Pro;
   - фотореализм недорого — FLUX.3; черновики за копейки — FLUX 3 Klein;
   - кириллица на постерах — Qwen Image 3;
   - логотипы и иконки в SVG — Recraft V4 Vector.
2. **Цена.** Дороже 30 ₽ или `n > 1` — сначала назови цену. Для черновиков
   используй низкое качество (`quality: low` / `1K`).
3. **Промпт.** Подробный, по-английски (если пользователь не просит иначе):
   объект, стиль, композиция, свет, палитра, фон. Текст на картинке — точной
   цитатой в кавычках на нужном языке.
4. **Результат в проект.** В ответе инструмента есть превью и ссылки с
   готовой командой `curl -fsSL -o …`. Сохрани файл туда, где он нужен
   (`public/`, `assets/`, `src/assets/`), дай осмысленное имя, при
   необходимости сконвертируй (webp, нужные размеры) и подключи в код с
   alt-текстом. Ссылки живут ограниченное время — не вставляй их в код.
   На Windows (PowerShell) — строка «PowerShell:» из ответа:
   `Invoke-WebRequest '<ссылка>' -OutFile <файл>` (просто `curl` там — алиас
   `Invoke-WebRequest` с другими флагами).
5. **Доработка.** «Поменяй фон», «добавь шляпу» — `edit_image` с
   `generation_id` прошлой генерации. Локальный файл — загрузи:

   ```bash
   curl -fsS -H "Authorization: Bearer $TENROUTER_API_KEY" -F file=@path/to/image.png https://10r.sokolov.io/imaginarium/v1/uploads
   ```

   Windows (PowerShell):

   ```powershell
   Invoke-RestMethod -Method Post -Uri https://10r.sokolov.io/imaginarium/v1/uploads -Headers @{Authorization="Bearer $env:TENROUTER_API_KEY"} -InFile path\to\image.png -ContentType image/png
   ```

   и передай полученный `file_token`.
6. **Ошибки.** Лимит исчерпан — скажи, сколько осталось, предложи модель
   дешевле или качество ниже; лимит обновляется в полночь. «Временно
   недоступен» — проблема на стороне сервиса, не повторяй в цикле.

## Готовые сценарии (MCP prompts)

`app_icon`, `website_illustration`, `logo_vector`, `enhance_prompt` — вызови
нужный prompt сервера `imaginarium`, если клиент их поддерживает, или следуй
тем же шагам вручную.
