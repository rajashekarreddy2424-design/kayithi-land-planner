import {
    lineString,
    featureCollection
} from "@turf/turf";


class RoadCenterlineEngine {

    constructor() {

        this.MIN_LENGTH_METERS = 0.5;

    }


    /*
     * ============================================================
     * NORMALIZE COORDINATE
     * ============================================================
     */

    normalizeCoordinate(
        coordinate
    ) {

        if (
            !Array.isArray(
                coordinate
            ) ||
            coordinate.length < 2
        ) {

            return null;

        }


        const longitude =
            Number(
                coordinate[0]
            );


        const latitude =
            Number(
                coordinate[1]
            );


        if (
            !Number.isFinite(
                longitude
            ) ||
            !Number.isFinite(
                latitude
            )
        ) {

            return null;

        }


        return [
            longitude,
            latitude
        ];

    }


    /*
     * ============================================================
     * GET SEGMENT COORDINATES
     * ============================================================
     */

    getCoordinates(
        segment
    ) {

        const geometryCoordinates =
            segment
                ?.geometry
                ?.geometry
                ?.coordinates;


        if (
            Array.isArray(
                geometryCoordinates
            ) &&
            geometryCoordinates.length >= 2
        ) {

            return geometryCoordinates
                .map(
                    coordinate =>
                        this.normalizeCoordinate(
                            coordinate
                        )
                )
                .filter(
                    Boolean
                );

        }


        const start =
            this.normalizeCoordinate(
                segment?.junction
            );


        const end =
            this.normalizeCoordinate(
                segment?.destination
            );


        if (
            start &&
            end
        ) {

            return [
                start,
                end
            ];

        }


        return [];

    }


    /*
     * ============================================================
     * BUILD CENTERLINE
     * ============================================================
     */

    buildCenterline(
        segment,
        index
    ) {

        const coordinates =
            this.getCoordinates(
                segment
            );


        if (
            coordinates.length < 2
        ) {

            return null;

        }


        return lineString(
            coordinates,
            {

                id:
                    segment?.id ??
                    `V26-ROAD-${index + 1}`,

                type:
                    "ROAD_CENTERLINE",

                regionId:
                    segment?.regionId,

                sourceSegmentId:
                    segment?.id,

                lengthMeters:
                    Number(
                        segment?.lengthMeters || 0
                    )

            }
        );

    }


    /*
     * ============================================================
     * BUILD CENTERLINES
     * ============================================================
     */

    build(
        network
    ) {

        const segments =
            network
                ?.segments || [];


        const centerlines = [];

        const invalidSegments = [];


        segments.forEach(
            (
                segment,
                index
            ) => {

                const centerline =
                    this.buildCenterline(
                        segment,
                        index
                    );


                if (
                    !centerline
                ) {

                    invalidSegments.push(
                        segment?.id ??
                        `SEGMENT-${index + 1}`
                    );

                    return;

                }


                centerlines.push(
                    centerline
                );

            }
        );


        const totalLengthMeters =
            centerlines.reduce(
                (
                    total,
                    centerline
                ) =>
                    total +
                    Number(
                        centerline
                            ?.properties
                            ?.lengthMeters ||
                        0
                    ),
                0
            );


        return {

            valid:
                centerlines.length > 0 &&
                invalidSegments.length === 0,

            status:
                invalidSegments.length === 0
                    ? "ROAD_CENTERLINES_GENERATED"
                    : "ROAD_CENTERLINES_PARTIAL",

            totalSegments:
                segments.length,

            centerlineCount:
                centerlines.length,

            invalidSegmentCount:
                invalidSegments.length,

            invalidSegments,

            totalLengthMeters,

            centerlines,

            featureCollection:
                featureCollection(
                    centerlines
                )

        };

    }


    generate(
        network
    ) {

        return this.build(
            network
        );

    }

}


export default
    new RoadCenterlineEngine();