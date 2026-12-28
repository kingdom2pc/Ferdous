import React from 'react';
import { ThemeModal } from './ThemeModal';
import { StoreSettings } from '../types';

export interface ThemeSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeSettings: StoreSettings;
  onUpdateSettings: (action: React.SetStateAction<StoreSettings>) => void;
}

export const ThemeSwitcherModal: React.FC<ThemeSwitcherModalProps> = ({
  isOpen,
  onClose,
  storeSettings,
  onUpdateSettings,
}) => {
  return (
    <ThemeModal
      isOpen={isOpen}
      onClose={onClose}
      storeSettings={storeSettings}
      onUpdateSettings={(updated) => onUpdateSettings(updated)}
    />
  );
};

export default ThemeSwitcherModal;
