class TargetShareEngine {

    /**
     * Calculate the target area for each share.
     *
     * This is only the mathematical starting point.
     * The actual geometry of the six shares will be
     * generated later by the partition engine.
     */
    calculate({
        familyArea = 0,
        shareCount = 6
    }) {

        const totalArea =
            Number(familyArea);

        const count =
            Number(shareCount);


        if (
            !Number.isFinite(totalArea) ||
            totalArea < 0
        ) {

            throw new Error(
                "Family area must be a valid non-negative number."
            );

        }


        if (
            !Number.isInteger(count) ||
            count <= 0
        ) {

            throw new Error(
                "Share count must be a positive integer."
            );

        }


        const targetArea =
            totalArea / count;


        return {

            shareCount:
                count,

            familyArea:
                totalArea,

            targetArea,

            tolerance: {

                percentage: 5,

                acres:
                    targetArea * 0.05

            }

        };

    }


    /**
     * Calculate difference between actual
     * and target area.
     */
    areaDifference(
        area,
        targetArea
    ) {

        const actual =
            Number(area);

        const target =
            Number(targetArea);


        const difference =
            actual - target;


        const absoluteDifference =
            Math.abs(
                difference
            );


        const percentage =
            target === 0
                ? 0
                : (
                    absoluteDifference /
                    target
                ) * 100;


        return {

            acres:
                difference,

            absoluteAcres:
                absoluteDifference,

            percentage

        };

    }


    /**
     * Check whether an area is within
     * the allowed tolerance.
     */
    isWithinTolerance(
        area,
        targetArea,
        tolerancePercentage = 5
    ) {

        const difference =
            this.areaDifference(
                area,
                targetArea
            );


        return (
            difference.percentage <=
            Number(
                tolerancePercentage
            )
        );

    }

}


/*
 * IMPORTANT:
 *
 * LandPartitionOptimizer.js imports this module
 * using a default import.
 */

export default new TargetShareEngine();