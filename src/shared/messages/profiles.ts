// Profiles that apply themselves at set hours.
const ptBR = {
  profileSchedule: "Aplicar sozinho",
  profileScheduleDays: "Dias em que o perfil se aplica",
  profileScheduleAt: "Às",
  profileScheduleNote:
    "O perfil se aplica na hora marcada enquanto o DeskSwitch estiver aberto, como um clique. Se o computador estiver desligado ou suspenso nessa hora, ele espera o próximo dia marcado.",
  everyDay: "Todos os dias",
  weekdays: "Dias úteis",
  weekends: "Fins de semana",
};
const en = {
  profileSchedule: "Apply on its own",
  profileScheduleDays: "Days the profile applies",
  profileScheduleAt: "At",
  profileScheduleNote: "The profile applies at the set time while DeskSwitch is open, like a click. If the computer is off or asleep then, it waits for the next set day.",
  everyDay: "Every day",
  weekdays: "Weekdays",
  weekends: "Weekends",
} satisfies Record<keyof typeof ptBR, string>;

export const profileMessages = { ptBR, en };
