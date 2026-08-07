import FeatureModel from "./FeatureModel";

export default class BoundaryModel extends FeatureModel {

    constructor(data = {}) {

        super(data);

        this.totalArea = data.area || 0;

    }

}