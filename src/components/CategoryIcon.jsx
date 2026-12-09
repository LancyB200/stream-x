import {
  Clapperboard, Cpu, Gamepad2, GraduationCap, MessageCircle, Music, Palette, Trophy, Tv,
} from "lucide-react";

const ICONS = {
  Gaming: Gamepad2,
  Music: Music,
  Sports: Trophy,
  Technology: Cpu,
  Creative: Palette,
  "Just Chatting": MessageCircle,
  Education: GraduationCap,
  Entertainment: Clapperboard,
};

function CategoryIcon({ category, size = 18, ...rest }) {
  const Icon = ICONS[category] || Tv;
  return <Icon size={size} {...rest} />;
}

export default CategoryIcon;
