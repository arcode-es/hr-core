import { manualPath } from './manuals';

describe('Manual de cada perfil', () => {
  it('enlaza la guía del perfil en el idioma de la persona', () => {
    expect(manualPath('EMPLOYEE')).toBe('/manuales/manual-trabajadores.pdf');
    expect(manualPath('ADMIN', 'es')).toBe('/manuales/manual-administracion.pdf');
    expect(manualPath('EMPLOYEE', 'en')).toBe('/manuales/user-guide-staff.pdf');
    expect(manualPath('MANAGER', 'en')).toBe('/manuales/user-guide-managers.pdf');
    expect(manualPath('ADMIN', 'en')).toBe('/manuales/user-guide-admins.pdf');
    // Inspección ve lo mismo que un responsable, sin poder cambiarlo.
    expect(manualPath('INSPECTOR', 'en')).toBe('/manuales/user-guide-managers.pdf');
  });
});
