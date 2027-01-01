"""Whether deleting a property would take figures off a tax form."""
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.properties.property import Property
from app.repositories.tax import property_tax_figure_repo
from app.services.tax import form_4562_recompute
from app.services.tax.tax_form_figures import TaxFormFigures


async def find_tax_form_figures(db: AsyncSession, prop: Property) -> TaxFormFigures | None:
    """A saved amount, or depreciation an unfiled return takes up at its next recompute."""
    years = await property_tax_figure_repo.list_unfiled_tax_years(db, prop.organization_id)
    depreciates = any(form_4562_recompute.is_depreciated_in(prop, year) for year in years)
    saved = await property_tax_figure_repo.has_saved_figures(db, prop.organization_id, prop.id)
    if not saved and not depreciates:
        return None
    kept = await property_tax_figure_repo.has_figures_a_recompute_keeps(db, prop.organization_id, prop.id)
    return TaxFormFigures(recompute_clears=not depreciates and not kept)
