import { Bot, Cpu, Drone, FolderOpen, MountainSnow } from "lucide-react";
import type { SectionIcon as IconName } from "@/content/model";

const icons = {
  mountains: MountainSnow,
  robot: Bot,
  drone: Drone,
  chip: Cpu,
  folder: FolderOpen,
};

export function SectionIcon({ icon, size = 22 }: { icon: IconName; size?: number }) {
  const Icon = icons[icon];
  return <Icon size={size} strokeWidth={1.5} aria-hidden="true" />;
}
