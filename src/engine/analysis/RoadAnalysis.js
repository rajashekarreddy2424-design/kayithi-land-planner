import GeometryEngine from "../geometry/GeometryEngine";

class RoadAnalysis {

    /**
     * Determine whether a parcel has access to an existing road.
     */
    hasRoadAccess(
        parcel,
        roads,
        accessDistanceMeters = 30
    ) {
        if (!parcel || !roads?.length) {
            return false;
        }

        for (const road of roads) {

            if (!road?.feature) {
                continue;
            }

            // Direct intersection
            if (
                GeometryEngine.intersects(
                    parcel,
                    road.feature
                )
            ) {
                return true;
            }

            // Check whether the road is sufficiently close
            try {
                const roadBuffer =
                    GeometryEngine.buffer(
                        road.feature,
                        accessDistanceMeters
                    );

                if (
                    roadBuffer &&
                    GeometryEngine.intersects(
                        parcel,
                        roadBuffer
                    )
                ) {
                    return true;
                }

            } catch (error) {
                console.warn(
                    "Road proximity analysis failed:",
                    error
                );
            }
        }

        return false;
    }


    analyzeParcels(
        parcels,
        roads
    ) {
        return parcels.map(parcel => {

            const connected =
                this.hasRoadAccess(
                    parcel,
                    roads
                );

            return {
                parcelId: parcel.id,
                name: parcel.name,
                roadConnected: connected
            };

        });
    }

}


export default new RoadAnalysis();