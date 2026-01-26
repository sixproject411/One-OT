#ifndef JSON_TO_FIRESTORE_H
#define JSON_TO_FIRESTORE_H

#include <ArduinoJson.h>
#include <FirebaseClient.h>

namespace FirebaseJsonWrapper {

class JsonToFirestore {
public:
    static Values::Value convert(JsonVariant variant) {
        if (variant.is<JsonObject>()) {
            JsonObject obj = variant.as<JsonObject>();
            if (obj.containsKey("_lat") && obj.containsKey("_lng")) {
                double lat = obj["_lat"].as<double>();
                double lng = obj["_lng"].as<double>();
                return Values::Value(Values::GeoPointValue(Values::DoubleValue(lat), Values::DoubleValue(lng)));
            }
            if (obj.containsKey("_sv")) {
                String sv = obj["_sv"].as<String>();
                if (sv == "timestamp") {
                }
            }

            Values::MapValue mapValue;
            for (JsonPair p : obj) {
                mapValue.add(p.key().c_str(), convert(p.value()));
            }
            return Values::Value(mapValue);
        }
        else if (variant.is<JsonArray>()) {
            Values::ArrayValue arrayValue;
            JsonArray arr = variant.as<JsonArray>();
            for (JsonVariant v : arr) {
                arrayValue.add(convert(v));
            }
            return Values::Value(arrayValue);
        }
        else if (variant.is<const char*>()) {
            return Values::Value(Values::StringValue(variant.as<String>()));
        }
        else if (variant.is<bool>()) {
            return Values::Value(Values::BooleanValue(variant.as<bool>()));
        }
        else if (variant.is<int>() || variant.is<long>() || variant.is<long long>()) {
            return Values::Value(Values::IntegerValue(variant.as<int64_t>()));
        }
        else if (variant.is<float>() || variant.is<double>()) {
            return Values::Value(Values::DoubleValue(variant.as<double>()));
        }
        
        return Values::Value(Values::NullValue());
    }

    static Document<Values::Value> createDocument(JsonVariant json) {
        Document<Values::Value> doc;
        if (json.is<JsonObject>()) {
            JsonObject obj = json.as<JsonObject>();
            for (JsonPair p : obj) {
                doc.add(p.key().c_str(), convert(p.value()));
            }
        }
        return doc;
    }
    
    static String createMask(JsonVariant json, String prefix = "") {
        String mask = "";
        if (json.is<JsonObject>()) {
            JsonObject obj = json.as<JsonObject>();
            bool first = true;
            for (JsonPair p : obj) {
                String currentKey = p.key().c_str();
                String fullPath = (prefix.length() > 0) ? (prefix + "." + currentKey) : currentKey;

                bool isSpecial = (p.value().is<JsonObject>() && 
                                  (p.value().containsKey("_lat") || p.value().containsKey("_sv")));

                if (p.value().is<JsonObject>() && !isSpecial) {
                    String subMask = createMask(p.value(), fullPath);
                    if (subMask.length() > 0) {
                        if (!first) mask += ",";
                        mask += subMask;
                        first = false;
                    }
                } else {
                    if (!first) mask += ",";
                    mask += fullPath;
                    first = false;
                }
            }
        }
        return mask;
    }
};

} 

#endif
