export const LOGICIELS = {
  liguad: {
    slug: "liguad",
    path: "/logiciels/liguad",
    name: "LIGUAD",
    title: "LIGUAD pour Android",
    description: "Assistant gratuit pour traduire des messages WhatsApp, sans compte.",
    tagline: "Traduisez vos messages WhatsApp en un instant.",
    longDescription:
      "LIGUAD est un assistant Android gratuit qui traduit les messages WhatsApp reçus, sans compte et sans copier-coller.",
    icon: "📱",
    image: null,
    accent: "tw-from-emerald-500 tw-to-teal-600",
    features: [
      "Traduction instantanée des messages WhatsApp",
      "Aucun compte ni inscription",
      "Utilisation via le partage Android",
      "Interface simple, rapide et légère",
      "Connexion Internet requise pour la traduction",
    ],
    version: "0.1.0",
    size: "1,1 Mo",
    connection: "Connexion Internet requise",
    requirement: "Android 8.0 ou supérieur",
    meta: "Version 0.1.0 • Android 8.0+ • Connexion Internet requise",
    download: {
      href: "/downloads/liguad-android.apk",
      file: "LIGUAD-Android-0.1.0.apk",
      label: "Télécharger LIGUAD gratuitement",
    },
    seoTitle: "LIGUAD — Traduction WhatsApp pour Android — MboppiShop",
    seoDescription:
      "Téléchargez LIGUAD, l'application Android gratuite pour traduire vos messages WhatsApp sans compte.",
  },
  "holy-voice": {
    slug: "holy-voice",
    path: "/logiciels/holy-voice",
    name: "Holy Voice",
    title: "Holy Voice pour Android",
    description:
      "Recueil de 800 chants disponible hors connexion : recherche, favoris, listes de culte et projection.",
    tagline: "800 chants toujours avec vous, même hors connexion.",
    longDescription:
      "Holy Voice est un recueil de 800 chants avec recherche, favoris, listes de culte, notes et mode projection, utilisable sans Internet.",
    icon: null,
    image: "/downloads/holy-voice-icon.png",
    accent: "tw-from-indigo-500 tw-to-violet-600",
    features: [
      "800 chants disponibles hors connexion",
      "Recherche par titre, numéro ou parole",
      "Favoris, notes et listes de culte",
      "Mode projection plein écran",
      "Confort de lecture : sépia, police et interligne",
    ],
    version: "1.0.1",
    size: "19 Mo",
    connection: "Fonctionne hors connexion",
    requirement: "Android 7.0 ou supérieur",
    meta: "Version 1.0.1 • Android 7.0+ • 19 Mo • Fonctionne hors connexion",
    download: {
      href: "/downloads/holy-voice-android-arm64.apk",
      file: "Holy-Voice-1.0.1-arm64.apk",
      label: "Télécharger Holy Voice",
      alt: {
        href: "/downloads/holy-voice-android-arm32.apk",
        file: "Holy-Voice-1.0.1-arm32.apk",
      },
    },
    seoTitle: "Holy Voice — Recueil de 800 chants hors connexion — MboppiShop",
    seoDescription:
      "Téléchargez Holy Voice, le recueil de 800 chants pour Android : recherche, favoris, listes de culte et projection, hors connexion.",
  },
};

export const LOGICIEL_ORDER = ["liguad", "holy-voice"];
