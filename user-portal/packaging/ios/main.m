#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

@interface QijiApp : UIResponder <UIApplicationDelegate>
@end
@implementation QijiApp
@end

@interface QijiController : UIViewController
@end

@implementation QijiController

- (UIStatusBarStyle)preferredStatusBarStyle {
    UIColor *color = ((WKWebView *)self.view).themeColor;
    CGFloat red;
    if (![color getRed:&red green:NULL blue:NULL alpha:NULL]) return UIStatusBarStyleDefault;
    return red < 0.5 ? UIStatusBarStyleLightContent : UIStatusBarStyleDarkContent;
}

- (void)observeValueForKeyPath:(NSString *)keyPath ofObject:(id)object
    change:(NSDictionary *)change context:(void *)context {
    if (object == self.view && [keyPath isEqualToString:@"themeColor"]) {
        [self setNeedsStatusBarAppearanceUpdate];
    } else {
        [super observeValueForKeyPath:keyPath ofObject:object change:change context:context];
    }
}

@end

@interface QijiScene : UIResponder <UIWindowSceneDelegate, WKURLSchemeHandler, WKNavigationDelegate>
@property(nonatomic, strong) UIWindow *window;
@end

@implementation QijiScene

- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session
    options:(UISceneConnectionOptions *)options {
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    [config setURLSchemeHandler:self forURLScheme:@"qiji"];

    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    QijiController *controller = [QijiController new];
    WKWebView *web = [[WKWebView alloc] initWithFrame:self.window.bounds configuration:config];
    web.navigationDelegate = self;
    web.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    web.opaque = NO;
    web.backgroundColor = UIColor.systemBackgroundColor;
    controller.view = web;
    [web addObserver:controller forKeyPath:@"themeColor" options:0 context:NULL];
    self.window.rootViewController = controller;
    [self.window makeKeyAndVisible];
    [web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@"qiji://localhost/index.html"]]];
}

- (void)webView:(WKWebView *)web startURLSchemeTask:(id<WKURLSchemeTask>)task {
    NSURL *url = task.request.URL;
    NSString *path = url.path;
    NSDictionary *types = @{
        @"html": @"text/html; charset=utf-8", @"js": @"text/javascript",
        @"css": @"text/css", @"woff2": @"font/woff2", @"webp": @"image/webp",
        @"svg": @"image/svg+xml", @"png": @"image/png"
    };
    NSString *type = types[path.pathExtension];
    BOOL allowed = [url.host isEqualToString:@"localhost"] && ![path containsString:@".."] &&
        ([path isEqualToString:@"/index.html"] || [path hasPrefix:@"/assets/"] || [path hasPrefix:@"/guide/"]);
    NSData *data = nil;
    if (allowed && type) {
        NSString *root = [NSBundle.mainBundle.resourcePath stringByAppendingPathComponent:@"web"];
        data = [NSData dataWithContentsOfFile:[root stringByAppendingPathComponent:[path substringFromIndex:1]]];
    }
    if (!data) {
        [task didFailWithError:[NSError errorWithDomain:NSURLErrorDomain code:NSURLErrorFileDoesNotExist userInfo:nil]];
        return;
    }
    NSDictionary *headers = @{
        @"Content-Type": type, @"Access-Control-Allow-Origin": @"*",
        @"Content-Security-Policy": @"default-src 'self' qiji:; script-src 'self' qiji: 'unsafe-inline'; style-src 'self' qiji: 'unsafe-inline'; img-src 'self' qiji: data: blob:; font-src 'self' qiji: data:; connect-src 'self' qiji: https://api.github.com; object-src 'none'; frame-src 'none'; base-uri 'none'"
    };
    NSHTTPURLResponse *response = [[NSHTTPURLResponse alloc] initWithURL:url statusCode:200
        HTTPVersion:@"HTTP/1.1" headerFields:headers];
    [task didReceiveResponse:response];
    [task didReceiveData:data];
    [task didFinish];
}

- (void)webView:(WKWebView *)web stopURLSchemeTask:(id<WKURLSchemeTask>)task {
    // 所有本地文件均在请求回调内同步返回。
}

- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action
    decisionHandler:(void (^)(WKNavigationActionPolicy))decide {
    NSURL *url = action.request.URL;
    if ([url.scheme isEqualToString:@"qiji"] && [url.host isEqualToString:@"localhost"]) {
        decide(WKNavigationActionPolicyAllow);
        return;
    }
    decide(WKNavigationActionPolicyCancel);
    NSString *link = url.absoluteString;
    if ([link isEqualToString:@"https://ehallxgdt.swu.edu.cn/xsfwdt/sys/xggzptapp/index.do"] ||
        [link hasPrefix:@"https://github.com/rebornnight/run-helper/releases/"] ||
        [link isEqualToString:@"https://reqable.com/"]) {
        [UIApplication.sharedApplication openURL:url options:[NSDictionary new] completionHandler:nil];
    }
}
@end

int main(int argc, char **argv) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, nil, NSStringFromClass(QijiApp.class));
    }
}
