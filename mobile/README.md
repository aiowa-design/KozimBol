# KozimBol: телефон қосымшасы (Capacitor)

Бұл папкада сайтымызды **нағыз Android/iPhone қосымшасына** айналдыратын қабық бар.
Қосымша Render-дегі сайтты ашады. ЖИ мен кілттер бұрынғыдай серверде қалады, сондықтан
сайтты жаңартсаңыз, қосымша да автоматты түрде жаңарады.

Қосымшада ғана жұмыс істейтін мүмкіндіктер:
- **iPhone-да да діріл** (Haptics плагині);
- Android-та құлау анықталса, сенімді адамға **адамның қатысуынсыз SMS жіберу және қоңырау шалу**;
- Android-та телефонның өз дауысымен сөйлеу (TextToSpeech плагині).

> ⚠️ Бұл нұсқаулық пен Java файлдары құрастырылып тексерілген жоқ. Біздің ортада Android Studio жоқ.
> Қате шықса, экранның суретін Claude-қа жіберіңіз.

## Android (Windows компьютерде)

1. **Android Studio** орнатыңыз: https://developer.android.com/studio. Орнату кезінде бәрін әдепкі күйінде қалдырыңыз.
2. `capacitor.config.json` файлындағы `server.url` жолына **өз Render сілтемеңізді** жазыңыз
   (мысалы, `https://kozimbol.onrender.com`). Сілтемені Render-дегі сервис бетінен тексеріңіз.
3. `mobile` папкасында терминал ашыңыз (папканың адрес жолына `cmd` деп жазып, Enter басыңыз) және:
   ```
   npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/haptics
   npm install @capacitor-community/text-to-speech
   npx cap add android
   ```
   Екінші жол (телефонның өз дауысы) қате берсе, оны өткізіп жіберіңіз: қазақша дауыс бәрібір сервер арқылы жұмыс істейді.
4. `android-plugin` папкасындағы екі файлды көшіріңіз:
   `EmergencyPlugin.java` және `MainActivity.java` →
   `android\app\src\main\java\kz\nada\kozimbol\`.
   Ескі `MainActivity.java` файлын ауыстырыңыз.
5. `android-plugin\permissions.xml` ішіндегі жолдарды
   `android\app\src\main\AndroidManifest.xml` файлына, `<application` тегінің **үстіне** қойыңыз.
6. Терминалда:
   ```
   npx cap sync android
   npx cap open android
   ```
7. Android Studio ашылады. Төменгі жақтағы жүктеу (Gradle) біткенше күтіңіз (алғашқы рет 5–15 минут).
8. **Build → Build App Bundle(s) / APK(s) → Build APK(s)** басыңыз. Дайын болғанда **locate** басыңыз,
   `app-debug.apk` файлы ашылады.
9. Файлды телефонға жіберіп (Telegram, USB), ашыңыз. Телефон «белгісіз көздерден орнатуға рұқсат» сұрайды, рұқсат беріңіз.
10. Қосымшаны ашқанда камера, микрофон, орын, қоңырау және SMS рұқсаттарын беріңіз.

Сайтты жаңартсаңыз (GitHub → Render), қосымшаны қайта құрастырудың қажеті жоқ, ол Render-дегі жаңа нұсқаны ашады.

**Шектеу:** Google қосымша ішіндегі браузерден аккаунтқа кіруге рұқсат бермейді. Аккаунтқа кіру сайтта (Chrome/Safari) жұмыс істейді. Қосымшада кірмей-ақ қолдануға болады.

## iPhone

Тек **Mac** компьютерінде мүмкін:
```
npm install @capacitor/ios
npx cap add ios
npx cap open ios
```
Xcode-та **Signing & Capabilities** бөлімінде Apple ID-мен кіріп, iPhone-ды USB арқылы қосып, **Run** басыңыз.
`Info.plist` файлына камера, микрофон, орын және қозғалыс (Motion) рұқсаттарының сипаттамаларын қосу керек.
Тегін Apple ID-мен орнатылған қосымша 7 күн жұмыс істейді. Ұзағырақ қолдану үшін Apple Developer ($99/жыл) керек.
iPhone-да Apple қосымшаға өздігінен қоңырау шалуға және SMS жіберуге рұқсат бермейді. Ол жерде Telegram хабарламасы
мен экрандағы үлкен «Қоңырау шалу» батырмасы жұмыс істейді.
