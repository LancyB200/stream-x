export const CATEGORIES = [
  "Gaming",
  "Music",
  "Sports",
  "Technology",
  "Creative",
  "Just Chatting",
  "Education",
  "Entertainment",
];

export const CATEGORY_EMOJI = {
  Gaming: "🎮",
  Music: "🎵",
  Sports: "⚽",
  Technology: "💻",
  Creative: "🎨",
  "Just Chatting": "💬",
  Education: "📚",
  Entertainment: "🎬",
};

export const REACTIONS = ["❤️", "🔥", "😂", "👏", "😮"];

export const CHAT_MAX_LENGTH = 300;

// STUN finds a public route between peers. For viewers behind
// strict NATs add a TURN server via VITE_TURN_URL / _USERNAME / _CREDENTIAL.
export const ICE_SERVERS = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
    ],
  },
  ...(import.meta.env.VITE_TURN_URL
    ? [
        {
          urls: import.meta.env.VITE_TURN_URL,
          username: import.meta.env.VITE_TURN_USERNAME,
          credential: import.meta.env.VITE_TURN_CREDENTIAL,
        },
      ]
    : []),
];
