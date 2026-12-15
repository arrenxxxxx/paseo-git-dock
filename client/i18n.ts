import { defineTranslations, useTranslation } from "@getpaseo/plugin/client";
import en from "./locales/en.json";
import es from "./locales/es.json";
import fr from "./locales/fr.json";
import ja from "./locales/ja.json";
import ko from "./locales/ko.json";
import ptBR from "./locales/pt-BR.json";
import ru from "./locales/ru.json";
import ar from "./locales/ar.json";
import zhCN from "./locales/zh-CN.json";
export const messages = defineTranslations({
  resources: { en, es, fr, ja, ko, "pt-BR": ptBR, ru, ar, "zh-CN": zhCN },
});
export function useLabels() {
  const { t, locale } = useTranslation(messages);
  const feedback = (s: string) =>
    s.replace(/\[git-desk:([A-Za-z]+)\]/g, (source, key) =>
      Object.hasOwn(en, key) ? t(key as keyof typeof en) : source,
    );
  return { t, locale, feedback };
}
