export const motionTokens = {
  quick: 0.16,
  enter: 0.28,
  ease: [0.22, 1, 0.36, 1] as const,
}
export const enter = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: motionTokens.enter, ease: motionTokens.ease },
}

// Shared variants for future overlays, navigation and menus.
export const fade = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: motionTokens.quick } },
  exit: { opacity: 0, transition: { duration: motionTokens.quick } },
}
export const popover = {
  hidden: { opacity: 0, y: 4, scale: 0.98 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: motionTokens.quick, ease: motionTokens.ease } },
  exit: { opacity: 0, y: 4, transition: { duration: motionTokens.quick } },
}
