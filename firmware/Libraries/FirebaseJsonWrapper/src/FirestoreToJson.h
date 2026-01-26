#ifndef FIRESTORE_TO_JSON_H
#define FIRESTORE_TO_JSON_H

#include <ArduinoJson.h>
#include <FirebaseClient.h>

namespace FirebaseJsonWrapper {

class FirestoreToJson {
public:
    static void convert(JsonVariantConst src, JsonVariant dst) {
        if (src.containsKey("fields")) {
            if (src.containsKey("name")) {
                String fullPath = src["name"].as<String>();
                int lastSlash = fullPath.lastIndexOf('/');
                if (lastSlash != -1) {
                    dst["_id"] = fullPath.substring(lastSlash + 1);
                }
            }
            if (src.containsKey("createTime")) {
                dst["_createdAt"] = src["createTime"];
            }
            if (src.containsKey("updateTime")) {
                dst["_updatedAt"] = src["updateTime"];
            }

            convertMap(src["fields"], dst);
        } else if (src.containsKey("documents")) {
            // Flatten list response into array of simple objects
            dst.to<JsonArray>();
            JsonArrayConst docs = src["documents"];
            for (JsonVariantConst doc : docs) {
                convert(doc, dst.add<JsonObject>());
            }
        } else if (src.is<JsonObject>()) {
            // Handle raw Value object (e.g. {"stringValue": "..."})
            JsonObject obj = src.as<JsonObject>();
            if (isValueObject(obj)) {
                 convertValue(src, dst);
            } else {
                 // Unknown structure or empty
                 dst.set(src);
            }
        } else {
            dst.set(src);
        }
    }

    static void parseResponse(const String& payload, JsonDocument& doc) {
        JsonDocument raw;
        DeserializationError error = deserializeJson(raw, payload);
        if (!error) {
            convert(raw.as<JsonVariantConst>(), doc.to<JsonVariant>());
        }
    }

private:
    static bool isValueObject(JsonObjectConst obj) {
        // Quick check if object looks like a Firestore Value
        return obj.containsKey("stringValue") || 
               obj.containsKey("booleanValue") || 
               obj.containsKey("integerValue") || 
               obj.containsKey("doubleValue") ||
               obj.containsKey("mapValue") || 
               obj.containsKey("arrayValue") ||
               obj.containsKey("timestampValue") ||
               obj.containsKey("geoPointValue") ||
               obj.containsKey("nullValue");
    }

    static void convertMap(JsonVariantConst fields, JsonVariant dst) {
        if (!fields.is<JsonObject>()) return;
        
        JsonObjectConst obj = fields.as<JsonObjectConst>();
        // Don't wipe dst if we already added _id/_meta
        if (!dst.is<JsonObject>()) dst.to<JsonObject>(); 
        
        for (JsonPairConst p : obj) {
            convertValue(p.value(), dst[p.key()]);
        }
    }

    static void convertValue(JsonVariantConst val, JsonVariant dst) {
        if (val.containsKey("stringValue")) {
            dst.set(val["stringValue"]);
        } else if (val.containsKey("booleanValue")) {
            dst.set(val["booleanValue"]);
        } else if (val.containsKey("integerValue")) {
            dst.set(val["integerValue"].as<long long>());
        } else if (val.containsKey("doubleValue")) {
            dst.set(val["doubleValue"].as<double>());
        } else if (val.containsKey("timestampValue")) {
            dst.set(val["timestampValue"]);
        } else if (val.containsKey("nullValue")) {
            dst.set(nullptr);
        } else if (val.containsKey("mapValue")) {
            if (val["mapValue"].containsKey("fields")) {
                convertMap(val["mapValue"]["fields"], dst);
            } else {
                dst.to<JsonObject>();
            }
        } else if (val.containsKey("arrayValue")) {
            dst.to<JsonArray>();
            if (val["arrayValue"].containsKey("values")) {
                JsonArrayConst arr = val["arrayValue"]["values"];
                for (JsonVariantConst v : arr) {
                    convertValue(v, dst.add<JsonVariant>());
                }
            }
        } else if (val.containsKey("geoPointValue")) {
            JsonObject geo = dst.to<JsonObject>();
            geo["_lat"] = val["geoPointValue"]["latitude"];
            geo["_lng"] = val["geoPointValue"]["longitude"];
        } else if (val.containsKey("bytesValue")) {
            dst.set(val["bytesValue"]);
        } else if (val.containsKey("referenceValue")) {
            dst.set(val["referenceValue"]);
        } else {
            dst.set(val);
        }
    }
};

}

#endif
