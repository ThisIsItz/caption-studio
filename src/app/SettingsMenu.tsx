import {Menu, Moon, Sun} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {Segmented} from './controls';
import {LANGUAGES, useMessages, type Language} from './i18n';

export type Theme = 'light' | 'dark';

type Props = {
  language: Language;
  theme: Theme;
  onLanguage: (language: Language) => void;
  onTheme: (theme: Theme) => void;
};

export const SettingsMenu: React.FC<Props> = ({language, theme, onLanguage, onTheme}) => {
  const t = useMessages();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Closes on a click outside the menu or on Escape.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setIsOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="settings-menu" ref={menuRef}>
      <button
        className="settings-toggle"
        aria-label={t.settings.open}
        aria-expanded={isOpen}
        title={t.settings.open}
        onClick={() => setIsOpen((open) => !open)}
      >
        <Menu size={18} />
      </button>
      {isOpen ? (
        <div className="settings-popover" role="dialog" aria-label={t.settings.open}>
          <div className="setting">
            <h3>{t.settings.language}</h3>
            <Segmented label={t.settings.language} options={LANGUAGES} value={language} onChange={onLanguage} />
          </div>
          <div className="setting">
            <h3>{t.settings.theme}</h3>
            <Segmented
              label={t.settings.theme}
              options={[
                {value: 'light', label: <><Sun size={14} /> {t.settings.light}</>},
                {value: 'dark', label: <><Moon size={14} /> {t.settings.dark}</>},
              ]}
              value={theme}
              onChange={onTheme}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
};
