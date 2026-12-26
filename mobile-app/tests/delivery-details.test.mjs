import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCompleteDeliveryAddress,
  buildGoogleMapsUrl,
  getValidCoordinates,
} from "../src/utils/delivery-details.ts";

describe("Owner Order Details — Delivery Address, Coordinates & View in Map", () => {
  it("preserves complete manual address including house number even when formattedAddress is present", () => {
    const resolved = buildCompleteDeliveryAddress({
      address: "262 Buxi Bazaar, Roshan Bagh, Prayagraj",
      formattedAddress: "Roshan Bagh, Prayagraj, Uttar Pradesh, 211001, India",
      landmark: "Near Qadri Chemist",
      contact: "+916306536528",
      mapPinLabel: "Main Gate",
      deliveryInstructions: "Call on arrival",
      latitude: 25.4358123,
      longitude: 81.8463987,
    });

    assert.equal(resolved.primaryAddress, "262 Buxi Bazaar, Roshan Bagh, Prayagraj");
    assert.equal(resolved.mapAreaAddress, "Roshan Bagh, Prayagraj, Uttar Pradesh, 211001, India");
    assert.ok(resolved.copyableAddressText?.includes("262 Buxi Bazaar, Roshan Bagh, Prayagraj"));
    assert.ok(resolved.copyableAddressText?.includes("Near Qadri Chemist"));
    assert.ok(resolved.copyableAddressText?.includes("Call on arrival"));
  });

  it("does not truncate long multi-part addresses", () => {
    const longAddress =
      "Flat 1408, Tower B, Emerald Residency, 262 Buxi Bazaar Main Road, Opposite Central Market Complex, Prayagraj, Uttar Pradesh 211001";
    const resolved = buildCompleteDeliveryAddress({
      address: longAddress,
      landmark: "Near City Clock Tower",
      contact: "+919876543210",
    });

    assert.equal(resolved.primaryAddress, longAddress);
    assert.equal(resolved.primaryAddress?.length, longAddress.length);
  });

  it("preserves exact coordinate precision and rejects invalid/unpaired coordinates", () => {
    const valid = getValidCoordinates({
      address: "262 Buxi Bazaar",
      landmark: "",
      contact: "+919876543210",
      latitude: 25.43581234,
      longitude: 81.84639876,
    });
    assert.deepEqual(valid, {
      latitude: 25.43581234,
      longitude: 81.84639876,
      latitudeText: "25.43581234",
      longitudeText: "81.84639876",
      pairText: "25.43581234, 81.84639876",
    });

    assert.equal(
      getValidCoordinates({
        address: "262 Buxi Bazaar",
        landmark: "",
        contact: "+919876543210",
        latitude: 25.4358,
      }),
      null,
    );
    assert.equal(
      getValidCoordinates({
        address: "262 Buxi Bazaar",
        landmark: "",
        contact: "+919876543210",
        latitude: 95,
        longitude: 81.8463,
      }),
      null,
    );
  });

  it("opens exact Google Maps coordinates when available, and falls back to address for historical orders", () => {
    const coordTarget = buildGoogleMapsUrl({
      address: "262 Buxi Bazaar, Roshan Bagh, Prayagraj",
      landmark: "Near Qadri Chemist",
      contact: "+916306536528",
      latitude: 25.4358123,
      longitude: 81.8463987,
    });
    assert.deepEqual(coordTarget, {
      url: "https://www.google.com/maps/search/?api=1&query=25.4358123,81.8463987",
      mode: "coordinates",
    });

    const addressFallback = buildGoogleMapsUrl({
      address: "262 Buxi Bazaar, Roshan Bagh, Prayagraj",
      landmark: "Near Qadri Chemist",
      contact: "+916306536528",
    });
    assert.equal(addressFallback?.mode, "address");
    assert.equal(
      addressFallback?.url,
      "https://www.google.com/maps/search/?api=1&query=262%20Buxi%20Bazaar%2C%20Roshan%20Bagh%2C%20Prayagraj",
    );
  });

  it("handles missing address and coordinates gracefully", () => {
    assert.equal(buildCompleteDeliveryAddress(undefined).primaryAddress, null);
    assert.equal(getValidCoordinates(undefined), null);
    assert.equal(buildGoogleMapsUrl(undefined), null);
    assert.equal(
      buildGoogleMapsUrl({ address: "   ", landmark: "", contact: "" }),
      null,
    );
  });
});
