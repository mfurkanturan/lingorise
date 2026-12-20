import { LanguagePicker } from "../../../components/LanguagePicker";
import { Copy, Locale } from "../../../i18n/en";
import { C } from "../../../theme/colors";
import { SettingsRow } from "./SettingsRow";

interface Props {
  copy: Copy;
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
  meaningLanguage: Locale;
  onMeaningChange: (language: Locale) => void;
}

export function LanguageSettingsCard({ copy, locale, onLocaleChange, meaningLanguage, onMeaningChange }: Props) {
  return <>
    <SettingsRow isFirst icon="globe-outline" tint={C.successSoft} title={copy.profile.languageTitle}
      right={<LanguagePicker copy={copy} label={copy.profile.languageTitle} value={locale} onChange={onLocaleChange} />}
    />
    <SettingsRow icon="book-outline" tint={C.successSoft} title={copy.profile.meaningLanguage}
      right={<LanguagePicker copy={copy} label={copy.profile.meaningLanguage}
        value={meaningLanguage} onChange={onMeaningChange} />}
    />
  </>;
}
