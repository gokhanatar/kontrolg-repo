/** Detection data for i18n/permission-strings. */

/**
 * Per-language markers used to guess which language a permission string is written in.
 * `chars` are letters typical of the language; `words` are common words in permission text.
 * Add a language here to detect it.
 */
export const LANG_MARKERS: Record<string, { chars: RegExp; words: RegExp }> = {
  tr: { chars: /[ışğİ]/,              words: /\b(için|kullan\w*|erişir|kaydeder|fotoğraf\w*|konum\w*|galeri\w*|uygulama\w*|cihaz\w*)\b/i },
  de: { chars: /[äöüß]/,              words: /\b(die|der|das|und|Ihre|Ihren|verwendet|benötigt|Kamera|Zugriff|damit)\b/ },
  fr: { chars: /[àâçéèêëîïôùûœ]/,     words: /\b(votre|vos|pour|utilise|afin|accéder|appareil|permet)\b/i },
  es: { chars: /[ñ¿¡]/,               words: /\b(para|usa|utiliza|tus|tu|acceder|permite|cámara|aplicación)\b/i },
  it: { chars: /[àèéìòù]/,            words: /\b(per|usa|utilizza|tuoi|tua|accede|fotocamera|applicazione)\b/i },
  pt: { chars: /[ãõçáâêó]/,           words: /\b(para|usa|utiliza|seus|sua|acessar|câmera|aplicativo|permite)\b/i },
  nl: { chars: /[ëïĳ]/,               words: /\b(uw|gebruikt|toegang tot|zodat u)\b/i },
  pl: { chars: /[ąćęłńóśźż]/,         words: /\b(aby|twoje|używa|dostęp|aparat|urządzeni\w*)\b/i },
  ru: { chars: /[а-яА-ЯёЁ]/,          words: /(камер|доступ|использует|устройств|фотограф)/i },
  uk: { chars: /[іїєґ]/,              words: /(камер|доступ|використову)/i },
  ja: { chars: /[ぁ-んァ-ヶ一-龯]/,     words: /(カメラ|写真|位置情報|アクセス|使用)/ },
  ko: { chars: /[가-힣]/,              words: /(카메라|사진|위치|접근|사용)/ },
  zh: { chars: /[一-鿿]/,     words: /(相机|照片|位置|访问|使用|攝影機)/ },
  ar: { chars: /[؀-ۿ]/,     words: /(الكاميرا|الصور|الموقع|للوصول)/ },
  he: { chars: /[֐-׿]/,     words: /(מצלמה|תמונות|מיקום)/ },
  th: { chars: /[฀-๿]/,     words: /(กล้อง|รูปภาพ|ตำแหน่ง)/ },
  el: { chars: /[α-ωΑ-Ω]/,            words: /(κάμερα|φωτογραφ|τοποθεσία)/i },
  hi: { chars: /[ऀ-ॿ]/,     words: /(कैमरा|फ़ोटो|स्थान)/ },
  vi: { chars: /[ăâđêôơư]/,           words: /\b(máy ảnh|ảnh|vị trí|quyền)\b/i },
  id: { chars: /(?!)/,                words: /\b(untuk|menggunakan|aplikasi ini|perangkat)\b/i },
  sv: { chars: /[åäö]/,               words: /\b(för att|använder|din|dina|kamera|åtkomst)\b/i },
  da: { chars: /[æøå]/,               words: /\b(for at|bruger|din|dine|kamera|adgang)\b/i },
  nb: { chars: /[æøå]/,               words: /\b(for å|bruker|din|dine|kamera|tilgang)\b/i },
  fi: { chars: /[äö]/,                words: /\b(käyttää|jotta|kamera|sijain\w*|käyttöoikeu\w*)\b/i },
  cs: { chars: /[ěščřžýáíéůú]/,       words: /\b(pro|používá|přístup|fotoaparát|zařízení)\b/i },
  hu: { chars: /[őű]/,                words: /\b(hogy|használ|hozzáfér|kamera|eszköz)\b/i },
  ro: { chars: /[ășțîâ]/,             words: /\b(pentru|folosește|acces|cameră|dispozitiv)\b/i },
};

/** Letters from non-Latin alphabets: one hit is conclusive. */
export const NON_LATIN = /[Ѐ-ӿ֐-׿؀-ۿऀ-ॿ฀-๿぀-ヿ一-鿿가-힯]/;

/** Code that proves a declared permission is used. A key with no match here is reported as unused. */
export const USAGE_TO_API: Record<string, RegExp> = {
  NSCameraUsageDescription:            /getUserMedia|@capacitor\/camera|AVCaptureDevice|Camera\./,
  NSPhotoLibraryUsageDescription:      /accept=["']image|PHPicker|UIImagePicker|@capacitor\/camera|type=["']file/,
  NSPhotoLibraryAddUsageDescription:   /UIImageWriteToSavedPhotosAlbum|savePicture|PHPhotoLibrary|Filesystem\.writeFile|writeFile/,
  NSLocationWhenInUseUsageDescription: /geolocation|getCurrentPosition|CLLocationManager|@capacitor\/geolocation/,
  NSMicrophoneUsageDescription:        /getUserMedia[\s\S]{0,80}audio|AVAudioRecorder/,
  NSContactsUsageDescription:          /CNContactStore|@capacitor-community\/contacts/,
  NSFaceIDUsageDescription:            /LAContext|BiometricAuth|faceId/i,
  NSUserTrackingUsageDescription:      /ATTrackingManager|requestTrackingAuthorization|AppTrackingTransparency/,
};
