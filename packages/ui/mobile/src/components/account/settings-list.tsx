import { MenuSection, type MenuSectionProps } from '../primitives/menu-section';

export type SettingsListProps = MenuSectionProps;

export function SettingsList(props: SettingsListProps) {
  return <MenuSection {...props} />;
}
