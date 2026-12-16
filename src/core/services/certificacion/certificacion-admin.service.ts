import { Inject, Injectable } from '@nestjs/common';
import {
  EstadoBlockchain,
  EstadoCertificacion,
  EstadoProgresoCurso,
  TipoCertificacion,
} from '@prisma/client';
import { ListarCertificacionesAdminQueryDto } from 'src/application/dto/certificacion';
import { CERTIFICACION_REPOSITORY } from 'src/core/constants/constants';
import { Certificacion } from 'src/core/entities/certificacion/certificacion.entity';
import { CertificacionRepository } from 'src/core/repositories/certificacion/certificacion.repository';
import { BlockchainService } from 'src/core/services/blockchain/blockchain.service';
import { PrismaService } from 'src/core/services/prisma/prisma.service';
import { MINUTOS_PENDIENTE_TRABADO } from './certificacion.service';

const LIMITE_POR_DEFECTO = 20;
const CURSOS_EN_AVANCE = 10;

// Una fila de la tabla de gestión del panel admin
export interface CertificadoAdmin {
  id: string;
  codigoCertificado: string;
  nombreTitular: string;
  nombreCurso: string;
  idCurso: string;
  tipoCertificacion: TipoCertificacion;
  idUsuario: number;
  idCuentaAsociada: number | null;
  fechaEmision: Date;
  estado: EstadoCertificacion;
  fechaAnulacion: Date | null;
  motivoAnulacion: string | null;
  fueReemitido: boolean;
  urlCertificado: string;
  blockchain: {
    estado: EstadoBlockchain;
    error: string | null;
    tokenId: string | null;
    fechaRegistro: Date | null;
    urlToken: string | null;
    urlTransaccion: string | null;
    urlRevocacion: string | null;
  };
  // Qué botones tiene sentido mostrar; el back igual valida cada acción
  acciones: {
    anular: boolean;
    reemitir: boolean;
    reintentar: boolean;
  };
}

export interface ListadoCertificadosAdmin {
  items: CertificadoAdmin[];
  total: number;
  pagina: number;
  limite: number;
  totalPaginas: number;
}

export interface ResumenCertificadosAdmin {
  certificados: {
    total: number;
    emitidos: number;
    anulados: number;
    porTipo: { tipo: TipoCertificacion; cantidad: number }[];
    porEstadoBlockchain: { estado: EstadoBlockchain; cantidad: number }[];
  };
  progreso: {
    alumnosActivos: number;
    cursosCompletados: number;
    cursosEnProgreso: number;
    avancePorCurso: { idCurso: string; curso: string; avancePromedio: number; alumnos: number }[];
  };
  // Todavía no hay módulo de exámenes: puntajes y aprobación quedan pendientes
  examenes: null;
}

@Injectable()
export class CertificacionAdminService {
  constructor(
    @Inject(CERTIFICACION_REPOSITORY)
    private readonly repository: CertificacionRepository,
    private readonly blockchainService: BlockchainService,
    private readonly prisma: PrismaService,
  ) {}

  async listar(
    query: ListarCertificacionesAdminQueryDto,
  ): Promise<ListadoCertificadosAdmin> {
    // Sin transform en el ValidationPipe los query params llegan como texto
    const pagina = Number(query.pagina ?? 1);
    const limite = Number(query.limite ?? LIMITE_POR_DEFECTO);

    const { items, total } = await this.repository.buscarAdmin({
      busqueda: query.busqueda,
      tipo: query.tipo,
      estado: query.estado,
      estadoBlockchain: query.estadoBlockchain,
      desde: query.desde ? this.inicioDelDia(query.desde) : undefined,
      hasta: query.hasta ? this.finDelDia(query.hasta) : undefined,
      pagina,
      limite,
    });

    return {
      items: items.map((c) => this.paraTabla(c)),
      total,
      pagina,
      limite,
      totalPaginas: Math.ceil(total / limite),
    };
  }

  async resumen(): Promise<ResumenCertificadosAdmin> {
    const [porEstado, porTipo, porEstadoBlockchain, progresoPorEstado, titulares, avance] =
      await Promise.all([
        this.prisma.certificacion.groupBy({ by: ['estado'], _count: { _all: true } }),
        this.prisma.certificacion.groupBy({
          by: ['tipoCertificacion'],
          where: { estado: EstadoCertificacion.EMITIDA },
          _count: { _all: true },
        }),
        this.prisma.certificacion.groupBy({
          by: ['estadoBlockchain'],
          _count: { _all: true },
        }),
        this.prisma.progresoCurso.groupBy({ by: ['estado'], _count: { _all: true } }),
        this.prisma.progresoCurso.groupBy({ by: ['idUsuario', 'idCuentaAsociada'] }),
        this.prisma.progresoCurso.groupBy({
          by: ['idCurso'],
          _avg: { porcentaje: true },
          _count: { _all: true },
        }),
      ]);

    const cantidadPorEstado = (estado: EstadoCertificacion) =>
      porEstado.find((e) => e.estado === estado)?._count._all ?? 0;
    const progresoEn = (estado: EstadoProgresoCurso) =>
      progresoPorEstado.find((e) => e.estado === estado)?._count._all ?? 0;

    return {
      certificados: {
        total: porEstado.reduce((suma, e) => suma + e._count._all, 0),
        emitidos: cantidadPorEstado(EstadoCertificacion.EMITIDA),
        anulados: cantidadPorEstado(EstadoCertificacion.ANULADA),
        porTipo: porTipo.map((t) => ({
          tipo: t.tipoCertificacion,
          cantidad: t._count._all,
        })),
        porEstadoBlockchain: porEstadoBlockchain.map((b) => ({
          estado: b.estadoBlockchain,
          cantidad: b._count._all,
        })),
      },
      progreso: {
        alumnosActivos: titulares.length,
        cursosCompletados: progresoEn(EstadoProgresoCurso.COMPLETADO),
        cursosEnProgreso: progresoEn(EstadoProgresoCurso.EN_PROGRESO),
        avancePorCurso: await this.avancePorCurso(avance),
      },
      examenes: null,
    };
  }

  // Los cursos con más alumnos primero, con su nombre
  private async avancePorCurso(
    avance: { idCurso: string; _avg: { porcentaje: number | null }; _count: { _all: number } }[],
  ): Promise<ResumenCertificadosAdmin['progreso']['avancePorCurso']> {
    const principales = [...avance]
      .sort((a, b) => b._count._all - a._count._all)
      .slice(0, CURSOS_EN_AVANCE);

    const cursos = await this.prisma.curso.findMany({
      where: { id: { in: principales.map((a) => a.idCurso) } },
      select: { id: true, nombre: true },
    });
    const nombres = new Map(cursos.map((c) => [c.id, c.nombre]));

    return principales.map((a) => ({
      idCurso: a.idCurso,
      curso: nombres.get(a.idCurso) ?? 'Curso eliminado',
      avancePromedio: Math.round(a._avg.porcentaje ?? 0),
      alumnos: a._count._all,
    }));
  }

  private paraTabla(c: Certificacion): CertificadoAdmin {
    const emitida = c.estado === EstadoCertificacion.EMITIDA;
    const trabado =
      c.estadoBlockchain === EstadoBlockchain.PENDIENTE &&
      (Date.now() - c.fechaActualizacion.getTime()) / 60_000 > MINUTOS_PENDIENTE_TRABADO;

    return {
      id: c.id,
      codigoCertificado: c.codigoCertificado,
      nombreTitular: c.nombreTitular,
      nombreCurso: c.nombreCertificado,
      idCurso: c.idCurso,
      tipoCertificacion: c.tipoCertificacion,
      idUsuario: c.idUsuario,
      idCuentaAsociada: c.idCuentaAsociada,
      fechaEmision: c.fechaEmision,
      estado: c.estado,
      fechaAnulacion: c.fechaAnulacion,
      motivoAnulacion: c.motivoAnulacion,
      fueReemitido: c.idCertificadoReemplazo !== null,
      urlCertificado: `/api/certificaciones/${c.id}/descargar`,
      blockchain: {
        estado: c.estadoBlockchain,
        error: c.errorBlockchain,
        tokenId: c.tokenId,
        fechaRegistro: c.fechaRegistroBlockchain,
        urlToken: c.tokenId ? this.blockchainService.urlToken(c.tokenId) : null,
        urlTransaccion: c.txHash ? this.blockchainService.urlTransaccion(c.txHash) : null,
        urlRevocacion: c.txHashRevocacion
          ? this.blockchainService.urlTransaccion(c.txHashRevocacion)
          : null,
      },
      acciones: {
        // Mismas reglas que CertificacionService: no se toca mientras se registra
        anular: emitida && c.estadoBlockchain !== EstadoBlockchain.PENDIENTE,
        reemitir:
          emitida &&
          c.estadoBlockchain === EstadoBlockchain.REGISTRADO &&
          c.tokenId !== null &&
          c.walletDestino !== null,
        reintentar:
          trabado ||
          (emitida && c.estadoBlockchain === EstadoBlockchain.FALLIDO) ||
          (!emitida &&
            c.idCertificadoReemplazo === null &&
            c.estadoBlockchain === EstadoBlockchain.REGISTRADO),
      },
    };
  }

  // Las fechas del filtro son días completos en la hora de Perú (UTC-5)
  private inicioDelDia(fecha: string): Date {
    return new Date(`${fecha.slice(0, 10)}T00:00:00-05:00`);
  }

  private finDelDia(fecha: string): Date {
    return new Date(`${fecha.slice(0, 10)}T23:59:59.999-05:00`);
  }
}
