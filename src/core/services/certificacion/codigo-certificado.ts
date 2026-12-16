import { TipoCertificacion } from '@prisma/client';

// Código legible del certificado: CERT-<TIPO>-<INICIALES DEL CURSO>-<ID>[-<VERSIÓN>]
//   CERT-NINO-GR-017     niño (cuenta asociada 17), curso "Grooming - Niños"
//   CERT-PADRE-RV-014    padre (usuario 14), curso "Retos virales - Padres"
//   CERT-NINO-GR-017-2   reemisión del primero, o otro curso con las mismas iniciales
// Sin Ñ ni tildes: el código va en la URL del QR, en Bunny y queda grabado en Polygon.

const ETIQUETA_TIPO: Record<TipoCertificacion, string> = {
  RECONOCIMIENTO: 'PADRE',
  NINO: 'NINO',
  JOVEN: 'JOVEN',
};

// Palabras que no aportan inicial ("Ciencias de la tierra" → CT)
const CONECTORES = new Set([
  'A', 'AL', 'CON', 'DE', 'DEL', 'E', 'EL', 'EN', 'LA', 'LAS', 'LOS', 'O', 'PARA', 'POR', 'U', 'Y',
]);

const MAXIMO_INICIALES = 3;
const DIGITOS_ID = 3;

export interface DatosCodigoCertificado {
  tipoCertificacion: TipoCertificacion;
  idUsuario: number;
  idCuentaAsociada: number | null;
  nombreCertificado: string;
}

export function codigoBaseCertificado(datos: DatosCodigoCertificado): string {
  // El padre usa su id de usuario; niños y jóvenes, el de su cuenta asociada
  const id = datos.idCuentaAsociada ?? datos.idUsuario;
  return [
    'CERT',
    ETIQUETA_TIPO[datos.tipoCertificacion],
    inicialesCurso(datos.nombreCertificado),
    String(id).padStart(DIGITOS_ID, '0'),
  ].join('-');
}

// A partir de la segunda: CERT-NINO-GR-017-2, -3...
export function codigoConVersion(base: string, version: number): string {
  return version <= 1 ? base : `${base}-${version}`;
}

// Los cursos se llaman "Grooming - Niños", "Grooming - Padres"...: el certificado ya dice
// para quién es, así que en el PDF y en las iniciales va solo "Grooming"
export function nombreCursoSinTipo(nombreCurso: string): string {
  return nombreCurso.replace(/\s*-\s*(ni|jó|jo|pa)\S*\s*$/i, '').trim();
}

// "Grooming - Niños" → GR, "Retos virales - Jovenes" → RV, "Ciencias de la tierra" → CT
export function inicialesCurso(nombreCurso: string): string {
  const palabras = nombreCursoSinTipo(nombreCurso)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((palabra) => palabra && !CONECTORES.has(palabra));

  if (palabras.length === 0) return 'CU';
  if (palabras.length === 1) return palabras[0].slice(0, 2);
  return palabras
    .slice(0, MAXIMO_INICIALES)
    .map((palabra) => palabra[0])
    .join('');
}
