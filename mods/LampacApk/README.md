# LampacApk (3set patched)

Патч поверх upstream-модуля `Modules/LampacApk`.

## Что изменено

`LampacApkController.cs` — добавлен fallback на готовый подписанный APK, когда в
образе нет Android build-tools.

Сборка APK на лету требует `zipalign`, `apksigner` и `java`
(`LampacApkController.BuildApk` → `FindTool`). В образе `ghcr.io/lampac-nextgen/lampac`
их нет и в `Dockerfile` Android SDK не устанавливается, поэтому `/lampac.apk` и
`/android.apk` отдавали текст `Lampac APK build failed: zipalign not found.` (77 байт).

Теперь при исключении в `catch` контроллер проверяет `assets/prebuilt/lampac-3set.apk`
и, если файл есть, отдаёт его как обычный APK-файл:

```csharp
static string PrebuiltApk => Path.Combine(ModDir, "assets", "prebuilt", "lampac-3set.apk");
```

Измениния локализованы в двух местах: объявление `PrebuiltApk` и блок `catch`
в экшене `LampacApk`.

## Раскладка на сервере

```
/opt/lampac/mods/LampacApk/                     ← bind-mount в /lampac/module/LampacApk
├── LampacApkController.cs
├── LampacApk.csproj
├── ModInit.cs
├── manifest.json
└── assets/
    ├── template/lampac-template-unsigned.apk   ← из образа, 60 МБ
    └── prebuilt/lampac-3set.apk                ← готовый подписанный APK, 59 МБ
```

`assets/` не хранится в git: шаблон лежит в образе, а prebuilt APK — отдельный
артефакт сборки Android-клиента. Оба файла копируются на сервер вручную:

```bash
# шаблон из образа
docker cp lampac:/lampac/module/LampacApk/assets/template \
  /opt/lampac/mods/LampacApk/assets/

# готовый APK
cp /opt/apk/lampac-3set.apk /opt/lampac/mods/LampacApk/assets/prebuilt/lampac-3set.apk
```

Монтирование описано в `/opt/lampac/run.sh`:

```
-v "$MODS/LampacApk:/lampac/module/LampacApk"
```

Без этого mount патч не применяется — образ внутри контейнера остаётся нетронутым.

## Проверка

```bash
curl -s -o /dev/null -w '%{http_code} %{size_download}\n' http://127.0.0.1:9118/lampac.apk
# 200 59269568
```

## Ссылка в интерфейсе

Пункт «Скачать приложение для Android» добавляется плагином `mods/ThreeSet/3set.js`
через `Lampa.SettingsApi` в раздел «Приложение» (компонент `threeset_android`,
позиция `after: "interface"`). Кнопка открывает `{origin}/lampac.apk`, то есть тот же
endpoint, что и выше, — работает с любого домена, на котором открыт интерфейс.
