-- Una operación puede marcarse inactiva: se oculta de la lista principal y no se trabaja hasta reactivarla.
ALTER TABLE "Trafico" ADD COLUMN "inactivaEn" TIMESTAMP(3);
