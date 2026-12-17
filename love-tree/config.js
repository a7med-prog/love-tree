/**
 * Love Tree Configuration
 * Edit any of the values below to customize dates, messages, colors, or music.
 */
window.LoveTreeConfig = {
  // Name of the special person this site is made for
  recipientName: "Farida",

  // Tab title & share card metadata
  pageTitle: "For Farida ❤️",
  pageDescription: "To the love of my life, Farida — a little love tree growing just for you.",

  // Relationship start date & time (Local time: Year, Month [1-12], Day, Hour, Minute, Second)
  // Set to 7-4-2025 (April 7, 2025)
  startDate: {
    year: 2025,
    month: 4,
    day: 7,
    hour: 0,
    minute: 0,
    second: 0,
  },

  // Label shown above the live counter
  timerLabel: "Together since",

  // Initial screen dedication & prompt before clicking the center heart
  openingCaption: "Made with love for",
  startPrompt: "Tap the heart",

  // Love letter content (typed character by character)
  letter: {
    titlePrefix: "To the love of my life, ",
    titleSuffix: ":",
    paragraphs: [
      "If I could choose a safe place,\nit would always be right beside you.",
      "The longer I am with you,\nthe deeper I fall in love with you.",
      "Every moment we share turns into\nmy favorite memory forever.",
    ],
    signature: "— I Love You! by h",
    typeSpeedMs: 42,
  },

  // Background music configuration
  // To play Amr Diab - Tamally Maak (or any song), place your MP3 at assets/song.mp3.
  // If assets/song.mp3 is not present, the built-in romantic piano melody plays automatically.
  music: {
    src: "assets/song.mp3",
    title: "Amr Diab – Tamally Maak",
    fallbackTitle: "Romantic Piano Melody",
    volume: 0.65,
  },

  // Visual theme (matching the video aesthetic)
  theme: {
    background: "#F5E8DC",
    text: "#5C4033",
    trunk: "#2F6F61",
    ground: "#5C4033",
    seedHeart: "#E63946",
    canopyColors: [
      "#FF2E7E",
      "#FF4D8D",
      "#E63946",
      "#FF5C6C",
      "#FF758F",
      "#FF9EBB",
      "#FFB3C6",
      "#FFC2D1",
      "#FF7B54",
      "#FF9F68",
      "#FFB26B",
      "#FFD166",
      "#FFBE0B",
      "#C9184A",
      "#F72585",
    ],
  },

  // Interactive extras
  extras: {
    enableCursorHearts: true,
    enableTreeClickBurst: true,
    fallingHeartsCount: 28,
    canopyHeartsCount: 1050,
  },
};
