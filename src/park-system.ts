import { type World, createSystem, type UIKitMLAsset } from "@iwsdk/core";
import {
  Color,
  Group,
  Vector3,
  Euler,
  Quaternion,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from "three";
import { Ride } from "./ride";
import { Route, rides, type RideId } from "./routes";
import { buildPark, lobbyScenery } from "./park";
import { browser, el } from "./browser";
import { Sound } from "./audio";
import { RideReview, RideStatus } from "./components";
import { checkIdle } from "./offline";
import { XRDashboard } from "./xr-dashboard";

export class ParkSystem extends createSystem({}) {
  private ride = new Ride();
  private sound = new Sound();
  private ui!: ReturnType<typeof browser>;
  private root = new Group();
  private lookout = lobbyScenery();
  private park?: ReturnType<typeof buildPark>;
  private routes = new Map<RideId, Route>();
  private id: RideId = "alpine";
  private panel!: UIKitMLAsset;
  private session?: XRSession;
  private origin = new Vector3();
  private align = false;
  private awayMenu = false;
  private ready = false;
  private mix = false;
  private signal = new AbortController();
  private request = 0;
  private orientation = new Euler(0, 0, 0, "YXZ");
  private seatRotation = new Quaternion();
  private eye = new Vector3();
  private menuEye = new Vector3();
  private menuRotation = new Quaternion();
  private menuAngles = new Euler(0, 0, 0, "YXZ");
  private comfortOpacity = 0;
  private transitionOpacity = 0;
  private vrRequested = false;
  private listener = new Vector3();
  private listenerRight = new Vector3();
  private soundDirection = new Vector3();
  private listenerRotation = new Quaternion();
  private dashboard!: XRDashboard;
  private state!: ReturnType<World["createTransformEntity"]>;
  private mask = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: { strength: { value: 0 }, transition: { value: 0 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader:
        "varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.,1.); }",
      fragmentShader:
        "uniform float strength; uniform float transition; varying vec2 v; void main(){ gl_FragColor=vec4(0.02,0.05,0.1,max(transition,strength*smoothstep(0.55,1.35,length(v)))); }",
    }),
  );
  init() {
    const w = this.world,
      xr = w.renderer.xr;
    // IWSDK 1.2 connects tracking and its visual attachments separately.
    // The dashboard uses the SDK's pointing rays and hover feedback.
    const { controller, hand } = w.input.xr.visualAdapters;
    for (const adapter of [
      controller.left,
      controller.right,
      hand.left,
      hand.right,
    ]) {
      Object.assign(adapter, { connectVisual() {} });
    }
    this.root.name = "SkyRushh";
    this.state = w.createTransformEntity(this.root);
    this.state.addComponent(RideStatus);
    if (RideReview) this.state.addComponent(RideReview);
    this.mask.frustumCulled = false;
    this.mask.renderOrder = 999;
    this.mask.visible = false;
    this.root.add(this.mask, this.lookout);
    this.ui = browser(
      this.ride,
      this.sound,
      this.action,
      w.renderer.domElement,
      this.signal.signal,
    );
    this.panel = w.requireSceneObject<UIKitMLAsset>("dashboard");
    this.panel.visible = false;
    this.dashboard = new XRDashboard(this.panel, this.ride, this.sound);
    this.dashboard.bind(this.action, () => this.ready, this.cleanupFuncs);
    const interrupt = () => {
      this.ride.pause(true);
      this.sound.update(this.ride);
      this.ui.refresh();
    };
    const visibility = () => {
      if (
        document.hidden ||
        (this.session && this.session.visibilityState !== "visible")
      )
        interrupt();
    };
    const reset = () => {
      interrupt();
      this.align = true;
    };
    const grip = () => {
      if (!this.ride.route) return;
      this.action("pause");
      const head = this.player.head;
      head.getWorldPosition(this.menuEye);
      head.getWorldQuaternion(this.menuRotation);
      this.menuAngles.setFromQuaternion(this.menuRotation);
      this.menuAngles.x = this.menuAngles.z = 0;
      this.menuRotation.setFromEuler(this.menuAngles);
      this.awayMenu = true;
    };
    const pausePinches = new WeakSet<XRInputSource>();
    const startHandPinch = ({ inputSource }: XRInputSourceEvent) => {
      if (!inputSource.hand) return;
      // A pinch that starts on Resume belongs to the dashboard for its entire gesture.
      if (this.ride.moving) pausePinches.add(inputSource);
      else pausePinches.delete(inputSource);
    };
    const finishHandPinch = ({ inputSource }: XRInputSourceEvent) => {
      this.sound.unlock();
      if (pausePinches.delete(inputSource) && this.ride.moving) grip();
    };
    let space: XRReferenceSpace | null = null;
    const enter = () => {
      this.vrRequested = false;
      el("error").textContent = "";
      this.session = xr.getSession() ?? undefined;
      this.session?.addEventListener("visibilitychange", visibility);
      this.session?.addEventListener("squeezestart", grip);
      this.session?.addEventListener("selectstart", startHandPinch);
      this.session?.addEventListener("select", finishHandPinch);
      space = xr.getReferenceSpace();
      space?.addEventListener("reset", reset);
      this.ready = false;
      this.align = true;
      this.action("exit");
    };
    const end = () => {
      this.session?.removeEventListener("visibilitychange", visibility);
      this.session?.removeEventListener("squeezestart", grip);
      this.session?.removeEventListener("selectstart", startHandPinch);
      this.session?.removeEventListener("select", finishHandPinch);
      space?.removeEventListener("reset", reset);
      this.session = undefined;
      this.origin.set(0, 0, 0);
      this.action("exit");
    };
    document.addEventListener("visibilitychange", visibility);
    xr.addEventListener("sessionstart", enter);
    xr.addEventListener("sessionend", end);
    this.cleanupFuncs.push(() => {
      document.removeEventListener("visibilitychange", visibility);
      xr.removeEventListener("sessionstart", enter);
      xr.removeEventListener("sessionend", end);
      end();
      this.signal.abort();
      this.sound.dispose();
      this.mask.geometry.dispose();
      this.mask.material.dispose();
    });
    this.action("exit");
    this.prepareRoutes();
    navigator.xr
      ?.isSessionSupported("immersive-vr")
      .then((ok) => (el("vr").hidden = !ok))
      .catch(() => {});
    if (import.meta.env.MODE === "test")
      Object.assign(window, {
        parkTest: {
          ride: this.ride,
          world: w,
          look: this.ui.look,
          sound: this.sound,
        },
      });
  }
  private routeFor(id: RideId) {
    let route = this.routes.get(id);
    if (!route) {
      route = new Route(id);
      this.routes.set(id, route);
    }
    return route;
  }

  private prepareRoutes() {
    const prepare = (ids: RideId[]) => {
      const next = () => {
        if (
          this.signal.signal.aborted ||
          this.ride.phase !== "lobby" ||
          this.session ||
          this.vrRequested
        )
          return;
        const id = ids.shift();
        if (!id) return;
        try {
          this.routeFor(id);
        } catch (error) {
          console.warn("Route preparation failed. Boarding will retry.", error);
        }
        if (ids.length) prepare(ids);
      };
      if (typeof window.requestIdleCallback === "function")
        window.requestIdleCallback(next);
      else window.setTimeout(next, 80);
    };
    prepare(["alpine", "canyon"]);
  }

  private load(id: RideId) {
    const token = ++this.request;
    this.id = id;
    this.awayMenu = false;
    this.ride.reset("loading");
    this.park?.dispose();
    this.park = undefined;
    this.ui.look.reset();
    // The page's animation frame callbacks can stop during an immersive session.
    // Queue preparation independently so both the browser and headset can board.
    window.setTimeout(() => {
      if (token !== this.request) return;
      try {
        const route = this.routeFor(id);
        const showRoute =
          import.meta.env.DEV &&
          new URLSearchParams(location.search).has("track-debug");
        this.park = buildPark(route, this.world.scene, showRoute);
        this.root.add(this.park.group);
        this.ride.board(route);
      } catch (error) {
        console.error(error);
        this.ride.reset("error");
      }
      this.ui.refresh();
    }, 0);
  }
  private action = (key: string) => {
    const ride = this.ride,
      settings = this.sound.settings;
    if (key !== "exit" && key !== "test-sound") this.sound.unlock();
    switch (key) {
      case "vr":
        if (this.vrRequested || this.session) break;
        el("error").textContent = "";
        this.vrRequested = true;
        try {
          this.world.launchXR();
        } catch {
          this.vrFailed();
        }
        break;
      case "end":
        this.world.exitXR();
        break;
      case "alpine":
      case "canyon":
        this.load(key);
        break;
      case "other":
        this.load(this.id === "alpine" ? "canyon" : "alpine");
        break;
      case "retry":
        this.load(this.id);
        break;
      case "ready":
        this.ready = true;
        break;
      case "start":
        if (!this.session || this.ready) ride.start();
        break;
      case "resume":
        ride.resume();
        break;
      case "pause":
      case "cancel":
        ride.pause();
        break;
      case "speed":
        ride.cycleSpeed();
        break;
      case "forward":
        this.ui.look.reset();
        break;
      case "mute":
        settings.mute = !settings.mute;
        break;
      case "comfort":
        settings.comfort = !settings.comfort;
        break;
      case "mix":
        this.mix = !this.mix;
        break;
      case "music":
      case "effects":
      case "ambience":
        settings[key] =
          settings[key] >= 100 ? 0 : Math.min(100, settings[key] + 10);
        break;
      case "replay":
        if (ride.route && ride.phase === "complete") {
          ride.board(ride.route);
          this.ui.look.reset();
        }
        break;
      case "exit":
        if (this.session && ride.phase !== "lobby")
          this.transitionOpacity = 0.88;
        this.request++;
        this.mix = false;
        ride.reset();
        this.park?.dispose();
        this.park = undefined;
        this.ui.look.reset();
        this.world.scene.background = new Color("#8dcfee");
        break;
    }
    if (["comfort", "mute", "music", "effects", "ambience"].includes(key))
      this.sound.save();
    this.state.setValue(RideStatus, "muted", settings.mute);
    this.state.setValue(RideStatus, "vignette", settings.comfort);
    this.state.setValue(RideStatus, "music", settings.music);
    this.state.setValue(RideStatus, "effects", settings.effects);
    this.state.setValue(RideStatus, "ambience", settings.ambience);
    this.sound.update(ride);
    if (key === "test-sound") this.sound.preview(true);
    if (key === "alpine" || key === "canyon" || key === "vr" || key === "ready")
      this.sound.preview();
    this.ui.refresh();
    this.dashboard.invalidate();
    if (key === "exit") checkIdle();
  };
  private vrFailed() {
    this.vrRequested = false;
    el("error").textContent =
      "VR could not start. Both rides are available here.";
  }
  update(dt: number) {
    const ride = this.ride,
      session = this.session,
      player = this.player;
    this.lookout.visible = !!session && !ride.route;
    // IWSDK 1.2 consumes requestSession rejections and exposes pending state.
    if (this.vrRequested && !this.world.sessionRequestPending && !session)
      this.vrFailed();
    if (session) {
      const frame = this.world.renderer.xr.getFrame(),
        referenceSpace = this.world.renderer.xr.getReferenceSpace();
      const pose =
        frame && referenceSpace ? frame.getViewerPose(referenceSpace) : null;
      if (
        session.visibilityState !== "visible" ||
        (frame && referenceSpace && !pose)
      )
        ride.pause(true);
      else if (this.align && pose) {
        const { x, y, z } = pose.transform.position;
        this.origin.set(x, y, z);
        this.align = false;
      }
    } else if (document.hidden) ride.pause(true);
    if (RideReview) {
      const fraction = this.state.getValue(RideReview, "seek");
      if (typeof fraction === "number" && fraction >= 0) {
        if (ride.route && ride.moving) {
          ride.distance = ride.route.length * Math.min(0.99995, fraction);
          ride.speed = 0;
        }
        this.state.setValue(RideReview, "seek", -1);
      }
    }
    ride.tick(dt);
    const car = this.park?.car;
    if (car && ride.route) {
      ride.route.sample(ride.distance, car.position, car.quaternion);
      this.orientation.setFromQuaternion(car.quaternion, "YXZ");
      this.orientation.x *= session ? 0.48 : 0.92;
      this.orientation.z = 0;
      this.seatRotation.setFromEuler(this.orientation);
      this.eye
        .set(0, 1.54, 0)
        .applyQuaternion(car.quaternion)
        .add(car.position);
    } else {
      this.eye.set(0, 1.54, 0);
      this.seatRotation.identity();
    }
    player.quaternion.copy(this.seatRotation);
    this.panel.visible = !!session && !ride.moving;
    if (session) {
      player.position
        .copy(this.origin)
        .applyQuaternion(this.seatRotation)
        .negate()
        .add(this.eye);
      if (ride.moving || ride.phase === "lobby" || ride.phase === "countdown")
        this.awayMenu = false;
      if (this.panel.visible) {
        const panelRotation = this.awayMenu
          ? this.menuRotation
          : this.seatRotation;
        this.panel.position
          .set(0, 0, -1.55)
          .applyQuaternion(panelRotation)
          .add(this.awayMenu ? this.menuEye : this.eye);
        this.panel.quaternion.copy(panelRotation);
        this.dashboard.refresh(this.id, this.ready, this.mix);
      }
    } else {
      player.position.copy(this.eye);
      const camera = this.world.camera;
      camera.position.set(0, 0, 0);
      camera.rotation.set(
        this.ui.look.pitch - 0.12,
        this.ui.look.yaw,
        0,
        "YXZ",
      );
    }
    const targetOpacity =
      session && this.sound.settings.comfort && ride.moving ? 0.34 : 0;
    this.comfortOpacity +=
      (targetOpacity - this.comfortOpacity) * Math.min(1, Math.max(0, dt) * 4);
    this.transitionOpacity = Math.max(
      0,
      this.transitionOpacity - Math.min(dt, 0.1) * 3.8,
    );
    this.mask.visible =
      !!session && (this.comfortOpacity > 0.002 || this.transitionOpacity > 0);
    this.mask.material.uniforms.strength.value = this.comfortOpacity;
    this.mask.material.uniforms.transition.value = this.transitionOpacity;
    this.state.setValue(RideStatus, "phase", ride.phase);
    this.state.setValue(RideStatus, "ride", ride.route?.id ?? "");
    this.state.setValue(RideStatus, "distance", ride.distance);
    this.state.setValue(RideStatus, "speed", ride.speed);
    this.state.setValue(RideStatus, "reduced", ride.speedMultiplier === 0.65);
    this.state.setValue(RideStatus, "speedMultiplier", ride.speedMultiplier);
    this.ui.tick();
    const view = session ? player.head : this.world.camera;
    view.getWorldPosition(this.listener);
    view.getWorldQuaternion(this.listenerRotation);
    this.listenerRight.set(1, 0, 0).applyQuaternion(this.listenerRotation);
    // Bird calls by the alpine lake and canyon calls beside the lower pass.
    if (ride.route?.id === "alpine") this.soundDirection.set(59, 7, -20);
    else this.soundDirection.set(204, 5, -108);
    this.soundDirection.sub(this.listener);
    const distance = this.soundDirection.length();
    const pan =
      distance > 0 ? this.soundDirection.dot(this.listenerRight) / distance : 0;
    this.sound.update(ride, pan, Math.max(0, 1 - distance / 85));
  }
}
