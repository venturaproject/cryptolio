import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppUser } from '../user.entity';
import { PricesModule } from '../prices.module';
import { CurrencyPresentationService } from './currency-presentation.service';

@Module({
  imports: [TypeOrmModule.forFeature([AppUser]), PricesModule],
  providers: [CurrencyPresentationService],
  exports: [CurrencyPresentationService],
})
export class CurrencyModule {}
