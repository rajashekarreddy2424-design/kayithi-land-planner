import GeometryEngine from "../geometry/GeometryEngine";

class WaterAnalysis {

    findResourcesForParcel(
        parcel,
        resources
    ) {

        const result = [];

        for (const resource of resources) {

            const point =
                resource.feature;

            /*
             * Resource is inside parcel.
             */

            if (
                GeometryEngine.pointInsidePolygon(
                    point,
                    parcel.feature
                )
            ) {

                result.push({

                    resourceId: resource.id,

                    name: resource.name,

                    type: resource.type,

                    distanceKm: 0,

                    insideParcel: true

                });

                continue;
            }

            /*
             * Otherwise calculate distance
             * from resource to parcel centroid.
             */

            const centroid =
                GeometryEngine.centroid(
                    parcel.feature
                );

            if (!centroid) {
                continue;
            }

            const distanceKm =
                GeometryEngine.distanceKm(
                    point,
                    centroid
                );

            result.push({

                resourceId: resource.id,

                name: resource.name,

                type: resource.type,

                distanceKm,

                insideParcel: false

            });

        }

        return result.sort(
            (a, b) =>
                a.distanceKm -
                b.distanceKm
        );
    }

    analyzeParcels(
        parcels,
        resources
    ) {

        return parcels.map(parcel => {

            const nearby =
                this.findResourcesForParcel(
                    parcel,
                    resources
                );

            return {

                parcelId: parcel.id,

                name: parcel.name,

                resources: nearby,

                resourceCount: nearby.length,

                wellsInside:
                    nearby.filter(
                        r =>
                            r.insideParcel &&
                            (
                                r.type === "WELL" ||
                                r.type === "BOREWELL"
                            )
                    ).length

            };

        });

    }

}

export default new WaterAnalysis();