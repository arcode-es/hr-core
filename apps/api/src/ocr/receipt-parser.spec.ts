import { parseReceipt } from './receipt-parser';

const today = new Date('2026-12-02T12:00:00Z');

describe('Lectura del texto de un ticket', () => {
  it('ticket de bar: total, IVA, fecha, comercio y CIF', () => {
    const text = `
      BAR RESTAURANTE EL PUERTO
      C/ Mayor, 12 - 46001 Valencia
      CIF: B-46123456
      Fecha: 28/11/2026  Hora: 14:32
      2 MENU DEL DIA        24,00
      1 CAFE SOLO            1,40
      BASE IMPONIBLE        23,09
      IVA 10%                2,31
      TOTAL EUR            25,40
      EFECTIVO              30,00
      CAMBIO                 4,60
      GRACIAS POR SU VISITA`;
    expect(parseReceipt(text, today)).toEqual({
      amount: 25.4,
      taxAmount: 2.31,
      date: '2026-11-28',
      merchantName: 'Bar Restaurante El Puerto',
      merchantTaxId: 'B46123456',
    });
  });

  it('gasolinera: «IMPORTE», miles con punto, fecha con guiones y año corto', () => {
    const text = `
      ESTACION DE SERVICIO REPSOL
      NIF A28047223
      27-11-26 08:05
      GASOLEO A    52,31 L x 1,459
      IMPORTE      76,32 €
      I.V.A. 21%   13,25
      TARJETA      76,32`;
    expect(parseReceipt(text, today)).toMatchObject({ amount: 76.32, taxAmount: 13.25, date: '2026-11-27', merchantTaxId: 'A28047223' });
  });

  it('factura simplificada con «TOTAL A PAGAR», separador de miles y fecha con puntos', () => {
    const text = `
      FERRETERIA GARCIA S.L.
      Factura simplificada T-0042
      Fecha 01.12.2026
      Taladro percutor    1.089,99
      SUBTOTAL            1.089,99
      Cuota IVA (21%)       189,17
      TOTAL A PAGAR       1.089,99`;
    expect(parseReceipt(text, today)).toMatchObject({ amount: 1089.99, taxAmount: 189.17, date: '2026-12-01', merchantName: 'Ferreteria Garcia S.L.' });
  });

  it('peaje con punto decimal y sin IVA: lo que no está no se inventa', () => {
    const text = `
      AUTOPISTA AP-7
      Fecha 2026-11-30
      TOTAL: 7.45 EUR`;
    expect(parseReceipt(text, today)).toEqual({ amount: 7.45, taxAmount: null, date: '2026-11-30', merchantName: 'Autopista Ap-7', merchantTaxId: null });
  });

  it('sin palabra «total»: el importe mayor del ticket', () => {
    const text = `
      PARKING CENTRO
      Entrada 08:00  Salida 13:10
      Tarifa  4,20
      3,90
      Pagado 4,20`;
    expect(parseReceipt(text, today).amount).toBe(4.2);
  });

  it('descarta fechas imposibles o del futuro y texto ilegible', () => {
    expect(parseReceipt('TOTAL 12,00\n31/02/2026', today).date).toBeNull();
    expect(parseReceipt('TOTAL 12,00\n15/01/2027', today).date).toBeNull();
    expect(parseReceipt('', today)).toEqual({ amount: null, taxAmount: null, date: null, merchantName: null, merchantTaxId: null });
    expect(parseReceipt('~~ ## ..\n,,, ;;', today)).toEqual({ amount: null, taxAmount: null, date: null, merchantName: null, merchantTaxId: null });
  });

  it('ignora el IVA si sale mayor que el total y los importes absurdos', () => {
    const r = parseReceipt('TIENDA\nTOTAL 10,00\nIVA 21% 25,00', today);
    expect(r.amount).toBe(10);
    expect(r.taxAmount).toBeNull();
    expect(parseReceipt('TOTAL 99999999,00', today).amount).toBeNull();
  });

  it('confusiones típicas del OCR: O por 0 en importes y CIF con espacios', () => {
    const r = parseReceipt('PANADERIA\nC.I.F. B 12345678\nTOTAL 1O,5O', today);
    expect(r.amount).toBe(10.5);
    expect(r.merchantTaxId).toBe('B12345678');
  });
});
