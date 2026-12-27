import React from 'react';
import { ChevronDown } from 'lucide-react';
import { APP_CONFIG } from '../core/constants';
import { AppTab } from '../core/types';

interface TopBarProps {
  activeTab: AppTab;
  characterName: string;
  onSelectTab: (tab: AppTab) => void;
  onOpenCharacters: () => void;
}

const TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'oficina', label: 'Oficina' },
  { id: 'mesa', label: 'Mesa de Animação' },
  { id: 'exportacao', label: 'Exportação' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  characterName,
  onSelectTab,
  onOpenCharacters,
}) => {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#2A3042] bg-[#161922] px-4 lg:gap-8 lg:px-6">
      {/* Zona 1: Marca em linha única */}
      <span className="font-[var(--font-display)] text-base font-bold tracking-tight text-[#E6E9F2] whitespace-nowrap shrink-0 lg:text-lg">
        {APP_CONFIG.APP_NAME}
      </span>

      {/* Zona 2: As 3 telas na ordem solicitada */}
      <nav
        aria-label="Telas principais"
        className="flex items-center gap-4 overflow-x-auto sm:gap-6"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex h-14 items-center text-xs font-medium whitespace-nowrap shrink-0 transition-colors sm:text-sm ${
                isActive
                  ? 'text-[#FFFFFF]'
                  : 'text-[#9AA3B8] hover:text-[#E6E9F2]'
              }`}
            >
              {tab.label}
              {isActive && (
                <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#FF2EC4]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zona 3: Ação única para trocar/gerenciar personagens */}
      <button
        type="button"
        onClick={onOpenCharacters}
        className="flex min-h-[38px] max-w-[160px] shrink-0 items-center gap-1.5 rounded-lg border border-[#2A3042] bg-[#1E2230] px-3 text-xs font-medium text-[#E6E9F2] transition-colors hover:border-[#7FD4FF]/60 sm:max-w-[200px]"
      >
        <span className="truncate">{characterName}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#9AA3B8]" />
      </button>
    </header>
  );
};
