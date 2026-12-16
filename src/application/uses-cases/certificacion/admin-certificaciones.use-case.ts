import { Injectable } from '@nestjs/common';
import { ListarCertificacionesAdminQueryDto } from 'src/application/dto/certificacion';
import {
  CertificacionAdminService,
  ListadoCertificadosAdmin,
  ResumenCertificadosAdmin,
} from 'src/core/services/certificacion/certificacion-admin.service';
import { Result } from 'src/shared/domain/result/result';

@Injectable()
export class ListarCertificacionesAdminUseCase {
  constructor(private readonly service: CertificacionAdminService) {}

  async execute(
    query: ListarCertificacionesAdminQueryDto,
  ): Promise<Result<ListadoCertificadosAdmin>> {
    try {
      return Result.ok(await this.service.listar(query));
    } catch (error) {
      return Result.fail(error);
    }
  }
}

@Injectable()
export class ResumenCertificacionesAdminUseCase {
  constructor(private readonly service: CertificacionAdminService) {}

  async execute(): Promise<Result<ResumenCertificadosAdmin>> {
    try {
      return Result.ok(await this.service.resumen());
    } catch (error) {
      return Result.fail(error);
    }
  }
}
