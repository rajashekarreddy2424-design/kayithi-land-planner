import FeatureModel from "./FeatureModel";

export default class ShareModel extends FeatureModel {

    constructor(data = {}) {

        super(data);

        this.owner = data.owner || "";

        this.roadConnected = false;

        this.nearestRoad = null;

        this.nearestWell = null;

        this.color = data.color || "#4CAF50";

    }

}