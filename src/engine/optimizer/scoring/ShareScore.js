class ShareScore {

    calculate({

        area = 0,

        targetArea = 0,

        roadAccess = false,

        waterResources = 0,

        houses = 0,

        trees = 0,

        fragmentation = 0

    }) {

        /*
         * ============================================================
         * AREA SCORE
         * ============================================================
         *
         * 100 = exactly target area.
         *
         * The farther the candidate is from the target,
         * the lower the score.
         */

        let areaScore = 0;

        if (targetArea > 0) {

            const difference =
                Math.abs(
                    Number(area) -
                    Number(targetArea)
                );

            const percentage =
                (
                    difference /
                    targetArea
                ) * 100;

            areaScore =
                Math.max(
                    0,
                    100 -
                    percentage * 10
                );

        }


        /*
         * ============================================================
         * ROAD ACCESS
         * ============================================================
         */

        const roadScore =
            roadAccess
                ? 100
                : 0;


        /*
         * ============================================================
         * WATER ACCESS
         * ============================================================
         *
         * At this initial stage:
         *
         * 0 resources = 0
         * 1+ resources = 100
         *
         * We'll later make this much more sophisticated by
         * considering distance and fairness between all six shares.
         */

        const waterScore =
            Number(waterResources) > 0
                ? 100
                : 0;


        /*
         * ============================================================
         * HOUSE PROTECTION
         * ============================================================
         *
         * Houses are constraints, not something that should
         * automatically reduce the score.
         */

        const houseScore =
            Number(houses) >= 0
                ? 100
                : 0;


        /*
         * ============================================================
         * TREE PRESERVATION
         * ============================================================
         *
         * For now this is neutral.
         *
         * Later we'll calculate actual tree impact when candidate
         * geometries are generated.
         */

        const treeScore =
            Number(trees) >= 0
                ? 100
                : 0;


        /*
         * ============================================================
         * FRAGMENTATION
         * ============================================================
         */

        const fragmentationScore =
            Math.max(
                0,
                100 -
                Number(fragmentation) * 20
            );


        /*
         * ============================================================
         * WEIGHTED SCORE
         * ============================================================
         */

        const totalScore =

            areaScore * 0.40 +

            roadScore * 0.20 +

            waterScore * 0.15 +

            houseScore * 0.10 +

            treeScore * 0.05 +

            fragmentationScore * 0.10;


        return {

            total:
                Number(totalScore),

            areaScore,

            roadScore,

            waterScore,

            houseScore,

            treeScore,

            fragmentationScore

        };

    }

}


export default new ShareScore();