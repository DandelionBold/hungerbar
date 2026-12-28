// Hungerbar's menu over Claude's window, on a Mac. The menu itself is menu.js, the same on every system; macOS runs it with
// the JavaScript it carries (JavaScriptCore). Here: its window, its pointer and keys, and the talk with the mod, one JSON
// object a line over input and output, as the Windows program has it (tools/overlay/Program.cs says each line).
//
// It is made once on this Mac by Apple's own compiler (hooks/overlay-run.ts):
//   clang -fobjc-arc -O2 -framework Cocoa -framework Carbon -framework JavaScriptCore mac.m -o hungerbar-menu
//
// It asks for no permission. Of Claude's window it reads only where it is; its title macOS keeps to itself, so which session
// is on the screen the mod says ("here"). The key is one combination (RegisterEventHotKey), held only while Claude is the
// app in front. Newer versions of macOS give no program a key with Option alone: then Control goes with it, and the mod is
// told (instead {key}).
#import <Carbon/Carbon.h>
#import <Cocoa/Cocoa.h>
#import <JavaScriptCore/JavaScriptCore.h>

static NSString *const kClaude = @"com.anthropic.claudefordesktop";
static NSString *const kMine = @"io.github.DandelionBold.Hungerbar.mine";
static const NSTimeInterval kRest = 600, kFollow = 0.1;

@class Board;
static JSContext *js;
static JSValue *menu;
static Board *board;
static NSTimeInterval started;

// ---------- the talk with the mod ----------
static void tell(NSDictionary *line) {
    NSData *d = [NSJSONSerialization dataWithJSONObject:line options:0 error:nil];
    if (!d) return;
    fwrite(d.bytes, 1, d.length, stdout);
    fputc('\n', stdout);
    fflush(stdout);
}
static NSTimeInterval now(void) { return NSProcessInfo.processInfo.systemUptime * 1000; }
static JSValue *ask(NSString *method, NSArray *args) { return [menu invokeMethod:method withArguments:args ?: @[]]; }
static void closeMenu(NSString *why);

// ---------- Claude's window ----------
static NSRunningApplication *claudeApp(void) {
    NSRunningApplication *front = NSWorkspace.sharedWorkspace.frontmostApplication;
    if ([front.bundleIdentifier isEqualToString:kClaude]) return front;
    return [NSRunningApplication runningApplicationsWithBundleIdentifier:kClaude].firstObject;
}
static BOOL claudeInFront(void) { return [NSWorkspace.sharedWorkspace.frontmostApplication.bundleIdentifier isEqualToString:kClaude]; }

/// Claude's frontmost window: its place in Cocoa's way (from the bottom) and its number; NO when none is on the screen.
static BOOL claudeWindow(NSRect *place, NSInteger *number) {
    pid_t pid = claudeApp().processIdentifier;
    if (pid <= 0) return NO;
    NSArray *all = CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID));
    for (NSDictionary *w in all) {
        if ([w[(id)kCGWindowOwnerPID] intValue] != pid || [w[(id)kCGWindowLayer] intValue] != 0) continue;
        CGRect r;
        if (!CGRectMakeWithDictionaryRepresentation((__bridge CFDictionaryRef)w[(id)kCGWindowBounds], &r)) continue;
        // (small ones are its tooltips and pop-ups)
        if (r.size.width < 320 || r.size.height < 240) continue;
        CGFloat top = NSMaxY(NSScreen.screens.firstObject.frame);
        *place = NSMakeRect(r.origin.x, top - r.origin.y - r.size.height, r.size.width, r.size.height);
        *number = [w[(id)kCGWindowNumber] integerValue];
        return YES;
    }
    return NO;
}

// ---------- the menu's window ----------
/// By their place on the keyboard, so an Arabic or any other layout works: the Mac's key numbers as Windows' ones.
static int windowsKey(unsigned short k) {
    static const struct { unsigned short mac; int win; } keys[] = {
        {kVK_ANSI_A, 'A'}, {kVK_ANSI_B, 'B'}, {kVK_ANSI_C, 'C'}, {kVK_ANSI_D, 'D'}, {kVK_ANSI_E, 'E'}, {kVK_ANSI_F, 'F'}, {kVK_ANSI_G, 'G'}, {kVK_ANSI_H, 'H'}, {kVK_ANSI_I, 'I'},
        {kVK_ANSI_J, 'J'}, {kVK_ANSI_K, 'K'}, {kVK_ANSI_L, 'L'}, {kVK_ANSI_M, 'M'}, {kVK_ANSI_N, 'N'}, {kVK_ANSI_O, 'O'}, {kVK_ANSI_P, 'P'}, {kVK_ANSI_Q, 'Q'}, {kVK_ANSI_R, 'R'},
        {kVK_ANSI_S, 'S'}, {kVK_ANSI_T, 'T'}, {kVK_ANSI_U, 'U'}, {kVK_ANSI_V, 'V'}, {kVK_ANSI_W, 'W'}, {kVK_ANSI_X, 'X'}, {kVK_ANSI_Y, 'Y'}, {kVK_ANSI_Z, 'Z'},
        {kVK_ANSI_0, '0'}, {kVK_ANSI_1, '1'}, {kVK_ANSI_2, '2'}, {kVK_ANSI_3, '3'}, {kVK_ANSI_4, '4'}, {kVK_ANSI_5, '5'}, {kVK_ANSI_6, '6'}, {kVK_ANSI_7, '7'}, {kVK_ANSI_8, '8'}, {kVK_ANSI_9, '9'},
        {kVK_ANSI_Keypad0, 0x60}, {kVK_ANSI_Keypad1, 0x61}, {kVK_ANSI_Keypad2, 0x62}, {kVK_ANSI_Keypad3, 0x63}, {kVK_ANSI_Keypad4, 0x64}, {kVK_ANSI_Keypad5, 0x65}, {kVK_ANSI_Keypad6, 0x66},
        {kVK_ANSI_Keypad7, 0x67}, {kVK_ANSI_Keypad8, 0x68}, {kVK_ANSI_Keypad9, 0x69}, {kVK_Escape, 0x1B}, {kVK_Delete, 0x08}, {kVK_Tab, 0x09}, {kVK_Return, 0x0D}, {kVK_ANSI_KeypadEnter, 0x0D},
        {kVK_Space, 0x20}, {kVK_UpArrow, 0x26}, {kVK_DownArrow, 0x28}, {kVK_LeftArrow, 0x25}, {kVK_RightArrow, 0x27}, {kVK_PageUp, 0x21}, {kVK_PageDown, 0x22}, {kVK_ANSI_Minus, 0xBD},
        {kVK_ANSI_Semicolon, 0xBA}, {kVK_ANSI_Backslash, 0xDC}, {kVK_ANSI_Period, 0xBE}, {kVK_ANSI_Slash, 0xBF}, {kVK_ISO_Section, 0xE2},
    };
    for (size_t i = 0; i < sizeof keys / sizeof *keys; i++) if (keys[i].mac == k) return keys[i].win;
    return 0;
}

/// Keys come to it while Claude stays the app in front.
@interface Panel : NSPanel
@end
@implementation Panel
- (BOOL)canBecomeKeyWindow { return YES; }
@end

@interface Board : NSView
@property(nonatomic, strong) Panel *panel;
- (BOOL)show;
- (void)follow;
- (void)soon;
- (void)end;
@end

@implementation Board {
    CGImageRef _picture;
    NSTimer *_due, *_follow;
    BOOL _asked, _awake, _over;
    NSInteger _target;
    NSString *_shape;
    NSSize _size;
    CGFloat _wheel;
}

- (CGFloat)bits { return self.panel.backingScaleFactor ?: 2; }

- (BOOL)show {
    NSRect r;
    if (!claudeWindow(&r, &_target)) return NO;
    _awake = YES;
    Panel *p = self.panel = [[Panel alloc] initWithContentRect:r styleMask:NSWindowStyleMaskBorderless | NSWindowStyleMaskNonactivatingPanel backing:NSBackingStoreBuffered defer:NO];
    p.opaque = NO;
    p.backgroundColor = NSColor.clearColor;
    p.hasShadow = NO;
    p.releasedWhenClosed = NO;
    p.hidesOnDeactivate = NO;
    p.animationBehavior = NSWindowAnimationBehaviorNone;
    p.collectionBehavior = NSWindowCollectionBehaviorMoveToActiveSpace | NSWindowCollectionBehaviorFullScreenAuxiliary | NSWindowCollectionBehaviorIgnoresCycle;
    p.contentView = self;
    // (Claude's window has round corners)
    self.wantsLayer = YES;
    self.layer.cornerRadius = 10;
    self.layer.masksToBounds = YES;
    [self addTrackingArea:[[NSTrackingArea alloc] initWithRect:NSZeroRect options:NSTrackingMouseMoved | NSTrackingMouseEnteredAndExited | NSTrackingActiveAlways | NSTrackingInVisibleRect owner:self userInfo:nil]];
    [self sized];
    [self paint];
    [self toFront];
    _follow = [NSTimer timerWithTimeInterval:kFollow target:self selector:@selector(follow) userInfo:nil repeats:YES];
    [NSRunLoop.mainRunLoop addTimer:_follow forMode:NSRunLoopCommonModes];
    return YES;
}

/// Before every window while Claude is in front; just above Claude's, under the others, while another app is.
- (void)toFront {
    _over = YES;
    self.panel.level = NSFloatingWindowLevel;
    [self.panel makeKeyAndOrderFront:nil];
    [self.panel makeFirstResponder:self];
}
- (void)behind {
    _over = NO;
    self.panel.level = NSNormalWindowLevel;
    [self.panel orderWindow:NSWindowAbove relativeTo:_target];
}

- (void)follow {
    NSRect r;
    NSInteger n;
    BOOL front = claudeInFront();
    if (!claudeApp()) { closeMenu(@"window"); return; }
    if (!claudeWindow(&r, &n)) { // (minimised, hidden, or on another desktop)
        if (self.panel.visible) [self.panel orderOut:nil];
        return;
    }
    _target = n;
    if (!NSEqualRects(r, self.panel.frame)) { [self.panel setFrame:r display:NO]; [self sized]; [self soon]; }
    if (front && (!_over || !self.panel.visible)) [self toFront];
    else if (!front && (_over || !self.panel.visible)) [self behind];
    if (front != _awake) { _awake = front; ask(@"awake", @[@(front)]); [self soon]; }
}

- (void)sized {
    NSSize s = [self convertSizeToBacking:self.panel.frame.size];
    if (NSEqualSizes(s, _size)) return;
    _size = s;
    ask(@"size", @[@(s.width), @(s.height), @(96 * self.bits)]);
}
- (void)viewDidChangeBackingProperties { [super viewDidChangeBackingProperties]; if (self.panel) { [self sized]; [self soon]; } }

/// One drawing for all that came in since the last.
- (void)soon {
    if (_asked) return;
    _asked = YES;
    dispatch_async(dispatch_get_main_queue(), ^{ self->_asked = NO; [self paint]; });
}
- (void)paint {
    if (board && board != self) return;
    JSValue *part = ask(@"paint", nil);
    if (part.isObject) [self take:part];
    NSString *shape = ask(@"shape", nil).toString;
    if (![shape isEqualToString:_shape]) { _shape = shape; [self.panel invalidateCursorRectsForView:self]; [[self cursor] set]; }
    [_due invalidate];
    double ms = ask(@"due", nil).toDouble;
    _due = nil;
    if (!(ms >= 0)) return;
    _due = [NSTimer timerWithTimeInterval:MAX(0.01, ms / 1000) target:self selector:@selector(paint) userInfo:nil repeats:NO];
    [NSRunLoop.mainRunLoop addTimer:_due forMode:NSRunLoopCommonModes];
}
/// The menu's picture as it is now, and which part of the window that changes.
- (void)take:(JSValue *)part {
    size_t w = menu[@"w"].toUInt32, h = menu[@"h"].toUInt32;
    JSValue *px = menu[@"px"];
    JSContextRef c = js.JSGlobalContextRef;
    JSObjectRef o = JSValueToObject(c, px.JSValueRef, NULL);
    const uint8_t *from = o ? JSObjectGetTypedArrayBytesPtr(c, o, NULL) : NULL;
    if (!from || JSObjectGetTypedArrayByteLength(c, o, NULL) < w * h * 4) return;
    from += JSObjectGetTypedArrayByteOffset(c, o, NULL);
    NSData *copy = [NSData dataWithBytes:from length:w * h * 4];
    CGDataProviderRef d = CGDataProviderCreateWithCFData((__bridge CFDataRef)copy);
    CGColorSpaceRef rgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGImageRelease(_picture);
    _picture = CGImageCreate(w, h, 8, 32, w * 4, rgb, (CGBitmapInfo)kCGImageAlphaPremultipliedFirst | kCGBitmapByteOrder32Host, d, NULL, false, kCGRenderingIntentDefault);
    CGColorSpaceRelease(rgb);
    CGDataProviderRelease(d);
    CGFloat k = menu[@"scale"].toDouble / self.bits, H = self.bounds.size.height;
    double x0 = part[@"x0"].toDouble * k, y0 = part[@"y0"].toDouble * k, x1 = part[@"x1"].toDouble * k, y1 = part[@"y1"].toDouble * k;
    [self setNeedsDisplayInRect:NSInsetRect(NSMakeRect(x0, H - y1, x1 - x0, y1 - y0), -1, -1)];
}
- (void)drawRect:(NSRect)dirty {
    CGContextRef c = NSGraphicsContext.currentContext.CGContext;
    CGContextClearRect(c, dirty);
    if (!_picture) return;
    CGFloat k = menu[@"scale"].toDouble / self.bits, w = CGImageGetWidth(_picture) * k, h = CGImageGetHeight(_picture) * k;
    CGContextSetInterpolationQuality(c, kCGInterpolationNone);
    CGContextDrawImage(c, CGRectMake(0, self.bounds.size.height - h, w, h), _picture);
}

- (NSCursor *)cursor {
    if ([_shape isEqualToString:@"point"]) return NSCursor.pointingHandCursor;
    if ([_shape isEqualToString:@"no"]) return NSCursor.operationNotAllowedCursor;
    if ([_shape isEqualToString:@"sideways"]) return NSCursor.resizeLeftRightCursor;
    if ([_shape isEqualToString:@"updown"]) return NSCursor.resizeUpDownCursor;
    return NSCursor.arrowCursor;
}
- (void)resetCursorRects { [self addCursorRect:self.bounds cursor:[self cursor]]; }

// ---------- the pointer ----------
- (NSArray *)at:(NSEvent *)e {
    NSPoint p = [self convertPoint:e.locationInWindow fromView:nil];
    CGFloat s = self.bits;
    return @[@(p.x * s), @((self.bounds.size.height - p.y) * s)];
}
- (BOOL)acceptsFirstMouse:(NSEvent *)e { return YES; }
- (BOOL)acceptsFirstResponder { return YES; }
- (void)press:(NSString *)what with:(NSArray *)args { if (board != self) return; ask(what, args); if (board == self) [self soon]; }
- (void)mouseMoved:(NSEvent *)e { [self press:@"move" with:[self at:e]]; }
- (void)mouseDragged:(NSEvent *)e { [self press:@"move" with:[self at:e]]; }
- (void)mouseExited:(NSEvent *)e { [self press:@"gone" with:nil]; }
- (void)mouseDown:(NSEvent *)e {
    if (e.modifierFlags & NSEventModifierFlagControl) { [self rightMouseDown:e]; return; }
    [self press:@"down" with:[[self at:e] arrayByAddingObject:@((e.modifierFlags & NSEventModifierFlagShift) != 0)]];
}
- (void)mouseUp:(NSEvent *)e { [self press:@"up" with:nil]; }
- (void)rightMouseDown:(NSEvent *)e { [self press:@"right" with:[self at:e]]; }
- (void)otherMouseDown:(NSEvent *)e { if (e.buttonNumber == 2) [self press:@"middle" with:[self at:e]]; }
- (void)scrollWheel:(NSEvent *)e {
    // (a trackpad tells points, a wheel tells lines)
    _wheel += e.hasPreciseScrollingDeltas ? e.scrollingDeltaY / 30 : e.scrollingDeltaY;
    if (fabs(_wheel) < 0.1) return;
    CGFloat n = _wheel;
    _wheel = 0;
    [self press:@"wheel" with:@[@(n)]];
}

// ---------- the keys ----------
- (BOOL)key:(NSEvent *)e {
    int vk = windowsKey(e.keyCode);
    NSEventModifierFlags f = e.modifierFlags;
    if (!vk || board != self || (f & NSEventModifierFlagOption)) return NO;
    // (Command does here what Ctrl does on Windows)
    BOOL took = ask(@"key", @[@(vk), @((f & NSEventModifierFlagShift) != 0), @((f & (NSEventModifierFlagCommand | NSEventModifierFlagControl)) != 0)]).toBool;
    if (board == self) [self soon];
    return took;
}
- (void)keyDown:(NSEvent *)e { [self key:e]; } // (what the menu does not know is nobody's: no beep)
- (BOOL)performKeyEquivalent:(NSEvent *)e { return (e.modifierFlags & NSEventModifierFlagCommand) ? [self key:e] : NO; }

- (void)end {
    [_due invalidate];
    [_follow invalidate];
    _due = _follow = nil;
    [self.panel orderOut:nil];
    self.panel = nil;
}
- (void)dealloc { CGImageRelease(_picture); }
@end

// ---------- the menu's key ----------
static EventHotKeyRef held;
static NSString *keyName = @"", *called = @"";
static BOOL mine, saidTaken;
static NSString *saidInstead = @"";

static UInt32 macKey(unichar c) {
    for (unsigned short k = 0; k < 0x40; k++) if (windowsKey(k) == c) return k;
    return UINT32_MAX;
}
static void dropKey(void) { if (held) UnregisterEventHotKey(held); held = NULL; }
/// It is held while Claude is the app in front and this session is the one the person is in.
static void lookKey(void) {
    if (!keyName.length || !mine || !claudeInFront()) { dropKey(); return; }
    if (held) return;
    NSArray<NSString *> *parts = [keyName componentsSeparatedByString:@"+"];
    UInt32 mods = 0, code = macKey([parts.lastObject.uppercaseString characterAtIndex:0]);
    for (NSString *p in parts) mods |= [p isEqualToString:@"alt"] ? optionKey : [p isEqualToString:@"ctrl"] ? controlKey : [p isEqualToString:@"shift"] ? shiftKey : 0;
    if (code == UINT32_MAX || !mods) return;
    EventHotKeyID hot = {'Hbar', 1};
    NSString *got = keyName;
    OSStatus no = RegisterEventHotKey(code, mods, hot, GetEventDispatcherTarget(), 0, &held);
    if (no != noErr && !(mods & (controlKey | cmdKey))) {
        held = NULL;
        no = RegisterEventHotKey(code, mods | controlKey, hot, GetEventDispatcherTarget(), 0, &held);
        got = [@"ctrl+" stringByAppendingString:keyName];
    }
    if (no != noErr) {
        held = NULL;
        if (!saidTaken) tell(@{@"t": @"taken", @"key": keyName});
        saidTaken = YES;
        return;
    }
    if (saidTaken) tell(@{@"t": @"free", @"key": keyName});
    saidTaken = NO;
    if (![got isEqualToString:keyName] && ![got isEqualToString:saidInstead]) { saidInstead = got; tell(@{@"t": @"instead", @"key": got}); }
}
static OSStatus onKey(EventHandlerCallRef next, EventRef e, void *data) {
    if (board) closeMenu(@"key"); else tell(@{@"t": @"key"});
    return noErr;
}

// ---------- when nobody needs it ----------
static NSTimer *resting;
static void rest(BOOL on, BOOL spare) {
    [resting invalidate];
    resting = on ? [NSTimer scheduledTimerWithTimeInterval:kRest repeats:NO block:^(NSTimer *t) {
        if (board) return;
        if (spare) tell(@{@"t": @"spare"});
        exit(0);
    }] : nil;
}
/// The person is in this session now: its program has the key, and those of the other sessions give it back.
static void claim(void) {
    if (!mine) {
        mine = YES;
        tell(@{@"t": @"on", @"name": called, @"mine": @YES});
        [NSDistributedNotificationCenter.defaultCenter postNotificationName:kMine object:@(getpid()).stringValue userInfo:nil deliverImmediately:YES];
    }
    rest(!keyName.length && !board, NO);
}
static void setKey(NSDictionary *m) {
    NSString *k = [m[@"key"] isKindOfClass:NSString.class] ? m[@"key"] : @"";
    if (![k isEqualToString:keyName]) { dropKey(); keyName = k; saidTaken = NO; saidInstead = @""; }
    called = [m[@"name"] isKindOfClass:NSString.class] ? m[@"name"] : @"";
    if ([m[@"here"] boolValue]) claim();
    else rest(!mine || !keyName.length, mine == NO);
    lookKey();
}

// ---------- opening and closing ----------
static void openMenu(NSDictionary *m) {
    NSTimeInterval t0 = now();
    NSRect r;
    NSInteger n;
    if (!claudeWindow(&r, &n)) { tell(@{@"t": @"fail", @"why": @"the app's window was not found"}); return; }
    CGFloat s = NSScreen.mainScreen.backingScaleFactor;
    NSString *page = m[@"page"] ?: @"";
    if (!ask(@"open", @[@{@"page": page, @"name": m[@"name"] ?: @"Hungerbar", @"right": @([m[@"right"] boolValue]), @"w": @(r.size.width * s), @"h": @(r.size.height * s), @"dpi": @(96 * s)}]).toBool) {
        tell(@{@"t": @"fail", @"why": [@"no page " stringByAppendingString:page]});
        return;
    }
    if (board) { [board soon]; return; }
    Board *b = [[Board alloc] initWithFrame:NSMakeRect(0, 0, r.size.width, r.size.height)];
    if (![b show]) {
        [b end];
        ask(@"close", nil);
        tell(@{@"t": @"fail", @"why": @"the app's window was not found"});
        return;
    }
    board = b;
    rest(NO, NO);
    claim();
    lookKey();
    tell(@{@"t": @"shown", @"ms": @(round(now() - t0)), @"sinceStart": @(round(now() - started)), @"keys": @(b.panel.keyWindow)});
}
static void closeMenu(NSString *why) {
    Board *b = board;
    if (!b) return;
    board = nil;
    ask(@"close", nil);
    [b end];
    tell(@{@"t": @"closed", @"why": why});
    if ([why isEqualToString:@"window"]) exit(0);
    if (!keyName.length) rest(YES, NO);
}

static void hear(NSString *text) {
    NSDictionary *m = [NSJSONSerialization JSONObjectWithData:[text dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    if (![m isKindOfClass:NSDictionary.class]) return;
    NSString *t = m[@"t"];
    if ([t isEqual:@"open"]) openMenu(m);
    else if ([t isEqual:@"close"]) closeMenu(@"mod");
    else if ([t isEqual:@"key"]) setKey(m);
    else {
        ask(@"hear", @[[js[@"JSON"] invokeMethod:@"parse" withArguments:@[text]]]);
        [board soon];
    }
}

// ---------- the start ----------
int main(int argc, const char **argv) {
    @autoreleasepool {
        started = now();
        NSString *file = argc > 1 ? @(argv[1]) : [[@(argv[0]) stringByDeletingLastPathComponent] stringByAppendingPathComponent:@"menu.js"];
        NSString *code = [NSString stringWithContentsOfFile:file encoding:NSUTF8StringEncoding error:nil];
        js = [JSContext new];
        js.exceptionHandler = ^(JSContext *c, JSValue *e) {
            NSString *why = [NSString stringWithFormat:@"%@ (line %@)", e, e[@"line"]];
            tell(@{@"t": @"fail", @"why": why.length > 200 ? [why substringToIndex:200] : why});
            exit(1);
        };
        if (!code) { tell(@{@"t": @"fail", @"why": @"its file menu.js is not there"}); return 1; }
        [js evaluateScript:code withSourceURL:[NSURL fileURLWithPath:file]];
        NSDictionary *host = @{
            @"now": ^double { return now(); },
            @"tell": ^(JSValue *o) { NSDictionary *d = o.toDictionary; if (d) tell(d); },
            // (never from inside the menu's own work: it goes on using what closing takes away)
            @"leave": ^(NSString *why) { dispatch_async(dispatch_get_main_queue(), ^{ closeMenu(why); }); },
            @"copy": ^BOOL(NSString *text) { [NSPasteboard.generalPasteboard clearContents]; return [NSPasteboard.generalPasteboard setString:text forType:NSPasteboardTypeString]; },
            @"openLink": ^BOOL(NSString *url) { NSURL *u = [NSURL URLWithString:url]; return u && [NSWorkspace.sharedWorkspace openURL:u]; },
            @"clipboard": ^id { return [NSPasteboard.generalPasteboard stringForType:NSPasteboardTypeString] ?: (id)NSNull.null; },
        };
        menu = [js[@"HungerbarMenu"] invokeMethod:@"create" withArguments:@[host]];

        NSApplication *app = NSApplication.sharedApplication;
        app.activationPolicy = NSApplicationActivationPolicyAccessory; // (no icon in the Dock)
        EventTypeSpec press = {kEventClassKeyboard, kEventHotKeyPressed};
        InstallEventHandler(GetEventDispatcherTarget(), onKey, 1, &press, NULL, NULL);
        [NSWorkspace.sharedWorkspace.notificationCenter addObserverForName:NSWorkspaceDidActivateApplicationNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *n) { lookKey(); [board follow]; }];
        [NSDistributedNotificationCenter.defaultCenter addObserverForName:kMine object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *n) {
            if (!mine || [n.object isEqual:@(getpid()).stringValue]) return;
            mine = NO;
            lookKey();
            tell(@{@"t": @"on", @"name": @"", @"mine": @NO});
            rest(YES, YES);
        }];

        // the mod's lines; when they end, so does the program
        static NSMutableData *left;
        left = [NSMutableData new];
        static dispatch_source_t input;
        input = dispatch_source_create(DISPATCH_SOURCE_TYPE_READ, STDIN_FILENO, 0, dispatch_get_main_queue());
        dispatch_source_set_event_handler(input, ^{
            static char piece[1 << 16];
            ssize_t n = read(STDIN_FILENO, piece, sizeof piece);
            if (n <= 0) exit(0);
            [left appendBytes:piece length:(NSUInteger)n];
            for (;;) {
                const char *from = left.bytes, *end = memchr(from, '\n', left.length);
                if (!end) break;
                NSUInteger size = (NSUInteger)(end - from);
                NSString *line = [[NSString alloc] initWithBytes:from length:size encoding:NSUTF8StringEncoding];
                [left replaceBytesInRange:NSMakeRange(0, size + 1) withBytes:NULL length:0];
                if (line.length) @autoreleasepool { hear(line); }
            }
        });
        dispatch_resume(input);
        tell(@{@"t": @"hello", @"v": @1});
        rest(YES, NO);
        [app run];
    }
    return 0;
}
