#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(DdayWidgetBridge, NSObject)
RCT_EXTERN_METHOD(apply:(NSString *)action
                  owner:(NSString *)owner
                  item:(NSDictionary *)item
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
@end
