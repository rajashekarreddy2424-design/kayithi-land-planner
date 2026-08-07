import FeatureModel from "./FeatureModel";

export default class RoadModel extends FeatureModel {

    constructor(data = {}) {

        super(data);

        this.width = 30;

        this.length = data.length || 0;

    }

}