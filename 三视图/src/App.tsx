import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { motion, type Variants } from 'framer-motion';
import { Gauge, Grid2x2, Layers, Orbit, Pointer, RefreshCw, Sparkles } from 'lucide-react';

type ViewKey = 'top' | 'front' | 'side';
type ModelKey = 'cube' | 'cylinder' | 'sphere' | 'torus' | 'l-shape' | 'combo';

type ModelPreset = {
  key: ModelKey;
  name: string;
  description: string;
  create: () => THREE.Object3D;
};

const createMaterial = (color: string) =>
  new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    metalness: 0.1,
    roughness: 0.35,
    transparent: true,
    opacity: 0.98,
  });

const MODEL_PRESETS: ModelPreset[] = [
  {
    key: 'cube',
    name: '正方体',
    description: '基础教学立方体',
    create: () => new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), createMaterial('#5eead4')),
  },
  {
    key: 'cylinder',
    name: '圆柱体',
    description: '对称曲面示例',
    create: () => new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 2, 48), createMaterial('#93c5fd')),
  },
  {
    key: 'sphere',
    name: '球体',
    description: '圆曲面与投影',
    create: () => new THREE.Mesh(new THREE.SphereGeometry(1.25, 48, 32), createMaterial('#f472b6')),
  },
  {
    key: 'torus',
    name: '圆环体',
    description: '中空体投影',
    create: () => new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.35, 24, 90), createMaterial('#a78bfa')),
  },
  {
    key: 'l-shape',
    name: 'L 形体',
    description: '异形组合体',
    create: () => {
      const group = new THREE.Group();
      const mat = createMaterial('#34d399');
      const base = new THREE.Mesh(new THREE.BoxGeometry(2, 0.6, 0.6), mat);
      base.position.set(0, 0.3, 0);
      const vertical = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), mat);
      vertical.position.set(-0.7, 0.8, 0);
      group.add(base, vertical);
      return group;
    },
  },
  {
    key: 'combo',
    name: '阶梯体',
    description: '分段 & 挖孔示例',
    create: () => {
      const group = new THREE.Group();
      const mat = createMaterial('#fbbf24');
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 1.2), mat);
      base.position.y = 0.3;
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.6), mat);
      step.position.set(0, 0.9, 0.3);
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.7, 32), createMaterial('#0ea5e9'));
      column.position.set(0.4, 0.35, -0.1);
      group.add(base, step, column);
      return group;
    },
  },
];

const progressItems = [
  { label: 'React + Three.js 场景搭建', status: '完成' },
  { label: '正交三视图同步', status: '完成' },
  { label: '模型库切换', status: '完成' },
  { label: '对应关系高亮', status: '完成' },
  { label: '控制面板', status: '完成' },
  { label: 'Tailwind 风格美化', status: '完成' },
  { label: 'Framer Motion 动效', status: '完成' },
  { label: '响应式优化', status: '完成' },
];

const ORTHO_VIEWS: Array<{
  key: ViewKey;
  label: string;
  hint: string;
  position: [number, number, number];
  up: [number, number, number];
}> = [
  { key: 'top', label: '俯视图', hint: 'Top view / Z 轴向下', position: [0, 6, 0], up: [0, 0, -1] },
  { key: 'front', label: '正视图', hint: 'Front view / Y 轴向上', position: [0, 0, 6], up: [0, 1, 0] },
  { key: 'side', label: '侧视图', hint: 'Side view / Y 轴向上', position: [6, 0, 0], up: [0, 1, 0] },
];

const fadeIn: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: 'easeOut' } },
};

const staggered: Variants = {
  hidden: { opacity: 1 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
};

function App() {
  const mainViewportRef = useRef<HTMLDivElement | null>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mainMarkerRef = useRef<HTMLDivElement | null>(null);

  const orthoCanvasRefs: Record<ViewKey, MutableRefObject<HTMLCanvasElement | null>> = {
    top: useRef<HTMLCanvasElement>(null),
    front: useRef<HTMLCanvasElement>(null),
    side: useRef<HTMLCanvasElement>(null),
  };

  const orthoContainerRefs: Record<ViewKey, MutableRefObject<HTMLDivElement | null>> = {
    top: useRef<HTMLDivElement>(null),
    front: useRef<HTMLDivElement>(null),
    side: useRef<HTMLDivElement>(null),
  };

  const orthoMarkerRefs: Record<ViewKey, MutableRefObject<HTMLDivElement | null>> = {
    top: useRef<HTMLDivElement>(null),
    front: useRef<HTMLDivElement>(null),
    side: useRef<HTMLDivElement>(null),
  };

  const [selectedModel, setSelectedModel] = useState<ModelKey>('cube');
  const [autoRotate, setAutoRotate] = useState(true);
  const [rotationSpeed, setRotationSpeed] = useState(0.004);
  const [showGrid, setShowGrid] = useState(true);
  const [showAxes, setShowAxes] = useState(true);
  const [showProjection, setShowProjection] = useState(true);
  const [selectionInfo, setSelectionInfo] = useState<{
    point: [number, number, number];
    normal?: [number, number, number];
    model: string;
  } | null>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const mainCameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const mainRendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const orthoRenderersRef = useRef<Partial<Record<ViewKey, THREE.WebGLRenderer>>>({});
  const orthoCamerasRef = useRef<Partial<Record<ViewKey, THREE.OrthographicCamera>>>({});
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const axesRef = useRef<THREE.AxesHelper | null>(null);
  const activeObjectRef = useRef<THREE.Object3D | null>(null);
  const selectionMarkerRef = useRef<THREE.Mesh | null>(null);
  const defaultTargetRef = useRef(new THREE.Vector3(0, 0.6, 0));
  const loadModelRef = useRef<(key: ModelKey) => void>();

  const highlightPointRef = useRef<THREE.Vector3 | null>(null);
  const highlightNormalRef = useRef<THREE.Vector3 | null>(null);

  const autoRotateRef = useRef(autoRotate);
  const rotationSpeedRef = useRef(rotationSpeed);
  const showProjectionRef = useRef(showProjection);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    rotationSpeedRef.current = rotationSpeed;
  }, [rotationSpeed]);

  useEffect(() => {
    showProjectionRef.current = showProjection;
  }, [showProjection]);

  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showGrid;
  }, [showGrid]);

  useEffect(() => {
    if (axesRef.current) axesRef.current.visible = showAxes;
  }, [showAxes]);

  useEffect(() => {
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color('#0b1224');

    const ambient = new THREE.AmbientLight(0xffffff, 0.7);
    const directional = new THREE.DirectionalLight(0xffffff, 0.9);
    directional.position.set(4, 5, 6);
    scene.add(ambient, directional);

    const gridHelper = new THREE.GridHelper(12, 24, 0x334155, 0x1f2937);
    gridHelper.position.y = -0.01;
    gridHelper.visible = showGrid;
    scene.add(gridHelper);
    gridRef.current = gridHelper;

    const axesHelper = new THREE.AxesHelper(3.5);
    axesHelper.renderOrder = 1;
    axesHelper.visible = showAxes;
    scene.add(axesHelper);
    axesRef.current = axesHelper;

    const selectionMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 24, 24),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#f97316'),
        emissive: new THREE.Color('#fb923c'),
        emissiveIntensity: 0.6,
        metalness: 0.15,
        roughness: 0.2,
      }),
    );
    selectionMarker.visible = false;
    scene.add(selectionMarker);
    selectionMarkerRef.current = selectionMarker;

    const mainCanvas = mainCanvasRef.current;
    const mainContainer = mainViewportRef.current;
    if (!mainCanvas || !mainContainer) return;

    const mainRenderer = new THREE.WebGLRenderer({ canvas: mainCanvas, antialias: true, alpha: true });
    mainRendererRef.current = mainRenderer;
    mainRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const mainCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    mainCamera.position.set(3.8, 2.8, 3.8);
    mainCameraRef.current = mainCamera;

    const controls = new OrbitControls(mainCamera, mainRenderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2;
    controls.maxDistance = 15;
    controls.target.copy(defaultTargetRef.current);
    controlsRef.current = controls;

    const orthoRenderers: Partial<Record<ViewKey, THREE.WebGLRenderer>> = {};
    const orthoCameras: Partial<Record<ViewKey, THREE.OrthographicCamera>> = {};
    const viewSize = 3.2;

    ORTHO_VIEWS.forEach((view) => {
      const canvas = orthoCanvasRefs[view.key].current;
      const container = orthoContainerRefs[view.key].current;
      if (!canvas || !container) return;

      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

      const aspect = Math.max(container.clientWidth / container.clientHeight, 0.1);
      const camera = new THREE.OrthographicCamera(
        -viewSize * aspect,
        viewSize * aspect,
        viewSize,
        -viewSize,
        0.1,
        50,
      );
      camera.position.set(...view.position);
      camera.up.set(...view.up);
      camera.lookAt(0, 0, 0);

      orthoRenderers[view.key] = renderer;
      orthoCameras[view.key] = camera;
    });

    orthoRenderersRef.current = orthoRenderers;
    orthoCamerasRef.current = orthoCameras;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const hideMarkers = () => {
      if (mainMarkerRef.current) {
        mainMarkerRef.current.style.opacity = '0';
      }
      ORTHO_VIEWS.forEach((view) => {
        const marker = orthoMarkerRefs[view.key].current;
        if (marker) marker.style.opacity = '0';
      });
    };

    const updateMarkers = () => {
      const point = highlightPointRef.current;
      if (!point) {
        hideMarkers();
        return;
      }

      const place = (key: 'main' | ViewKey, camera?: THREE.Camera, container?: HTMLElement | null) => {
        const marker = key === 'main' ? mainMarkerRef.current : orthoMarkerRefs[key].current;
        if (!marker || !camera || !container) return;
        const projected = point.clone().project(camera);
        const x = ((projected.x + 1) / 2) * container.clientWidth;
        const y = ((-projected.y + 1) / 2) * container.clientHeight;
        marker.style.opacity = '1';
        marker.style.transform = `translate(${x - 10}px, ${y - 10}px)`;
        marker.dataset.project = showProjectionRef.current ? 'on' : 'off';
      };

      place('main', mainCamera, mainContainer);
      ORTHO_VIEWS.forEach((view) => {
        place(view.key, orthoCameras[view.key], orthoContainerRefs[view.key].current);
      });
    };

    const disposeObject = (object: THREE.Object3D) => {
      object.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose?.();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((mat) => mat.dispose());
          } else {
            mesh.material?.dispose?.();
          }
        }
      });
    };

    const centerObject = (object: THREE.Object3D) => {
      const box = new THREE.Box3().setFromObject(object);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      object.position.sub(center);
      object.position.y = size.y / 2;
      defaultTargetRef.current = new THREE.Vector3(0, Math.max(size.y * 0.45, 0.6), 0);
      controls.target.copy(defaultTargetRef.current);
      controls.update();
    };

    const loadModel = (key: ModelKey) => {
      const preset = MODEL_PRESETS.find((item) => item.key === key) ?? MODEL_PRESETS[0];
      const nextObject = preset.create();
      nextObject.name = preset.name;
      nextObject.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });

      if (activeObjectRef.current) {
        scene.remove(activeObjectRef.current);
        disposeObject(activeObjectRef.current);
      }

      centerObject(nextObject);
      scene.add(nextObject);
      activeObjectRef.current = nextObject;

      highlightPointRef.current = null;
      highlightNormalRef.current = null;
      setSelectionInfo(null);
      if (selectionMarkerRef.current) selectionMarkerRef.current.visible = false;
      hideMarkers();
    };

    loadModelRef.current = loadModel;
    loadModel(selectedModel);

    const handleSelect = (event: PointerEvent) => {
      const rect = mainRenderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, mainCamera);

      if (!activeObjectRef.current) return;
      const intersections = raycaster.intersectObject(activeObjectRef.current, true);
      if (!intersections.length) {
        highlightPointRef.current = null;
        highlightNormalRef.current = null;
        setSelectionInfo(null);
        if (selectionMarkerRef.current) selectionMarkerRef.current.visible = false;
        hideMarkers();
        return;
      }

      const { point, face, object } = intersections[0];
      highlightPointRef.current = point.clone();
      const normal = face?.normal
        ? face.normal.clone().transformDirection(object.matrixWorld).normalize()
        : null;
      highlightNormalRef.current = normal;
      setSelectionInfo({
        point: [Number(point.x.toFixed(2)), Number(point.y.toFixed(2)), Number(point.z.toFixed(2))],
        normal: normal
          ? [Number(normal.x.toFixed(2)), Number(normal.y.toFixed(2)), Number(normal.z.toFixed(2))]
          : undefined,
        model: activeObjectRef.current?.name ?? '模型',
      });

      if (selectionMarkerRef.current) {
        selectionMarkerRef.current.visible = true;
        selectionMarkerRef.current.position.copy(point);
      }

      updateMarkers();
    };

    mainRenderer.domElement.addEventListener('pointerdown', handleSelect);

    const resize = () => {
      const rect = mainContainer.getBoundingClientRect();
      mainRenderer.setSize(rect.width, rect.height);
      mainCamera.aspect = rect.width / rect.height;
      mainCamera.updateProjectionMatrix();

      ORTHO_VIEWS.forEach((view) => {
        const container = orthoContainerRefs[view.key].current;
        const renderer = orthoRenderers[view.key];
        const camera = orthoCameras[view.key];
        if (!container || !renderer || !camera) return;

        const { width, height } = container.getBoundingClientRect();
        const aspect = Math.max(width / height, 0.1);
        camera.left = -viewSize * aspect;
        camera.right = viewSize * aspect;
        camera.top = viewSize;
        camera.bottom = -viewSize;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height);
      });
    };

    resize();
    window.addEventListener('resize', resize);

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (autoRotateRef.current && activeObjectRef.current) {
        activeObjectRef.current.rotation.y += rotationSpeedRef.current;
      }
      controls.update();
      mainRenderer.render(scene, mainCamera);

      ORTHO_VIEWS.forEach((view) => {
        const renderer = orthoRenderers[view.key];
        const camera = orthoCameras[view.key];
        if (renderer && camera) {
          renderer.render(scene, camera);
        }
      });

      if (selectionMarkerRef.current && highlightPointRef.current) {
        selectionMarkerRef.current.visible = true;
        selectionMarkerRef.current.position.copy(highlightPointRef.current);
      }

      updateMarkers();
    };

    animate();

    return () => {
      window.removeEventListener('resize', resize);
      mainRenderer.domElement.removeEventListener('pointerdown', handleSelect);
      cancelAnimationFrame(frameId);
      controls.dispose();
      mainRenderer.dispose();
      Object.values(orthoRenderers).forEach((renderer) => renderer?.dispose());
      gridHelper.geometry.dispose();
      if (Array.isArray(gridHelper.material)) {
        gridHelper.material.forEach((material) => material.dispose());
      } else {
        gridHelper.material.dispose();
      }
      axesHelper.geometry.dispose();
      if (Array.isArray(axesHelper.material)) {
        axesHelper.material.forEach((material) => material.dispose());
      } else {
        axesHelper.material.dispose();
      }
      if (selectionMarker.geometry) {
        selectionMarker.geometry.dispose();
      }
      if (Array.isArray(selectionMarker.material)) {
        selectionMarker.material.forEach((material) => material.dispose());
      } else {
        selectionMarker.material.dispose();
      }
      if (activeObjectRef.current) {
        disposeObject(activeObjectRef.current);
      }
      scene.clear();
    };
  }, []);

  useEffect(() => {
    loadModelRef.current?.(selectedModel);
  }, [selectedModel]);

  const resetView = () => {
    const camera = mainCameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    camera.position.set(3.8, 2.8, 3.8);
    controls.target.copy(defaultTargetRef.current);
    controls.update();
  };

  return (
    <div className="app-shell">
      <div className="aurora aurora-left" />
      <div className="aurora aurora-right" />
      <motion.header className="hero card" variants={fadeIn} initial="hidden" animate="show">
        <div>
          <div className="phase-chip">
            <Sparkles size={16} />
            <span>Phase 4 · 视觉 & 动效已上线</span>
          </div>
          <h1>三视图教学演示</h1>
          <p className="muted">
            模型库切换、投影联动、高亮标记与控制面板已完成，现已加入 Tailwind 风格美化、Framer Motion 动效与移动端自适应。
          </p>
          <div className="tagline">
            <span className="pill">模型切换</span>
            <span className="pill soft">Framer Motion 动效</span>
            <span className="pill soft">响应式优化</span>
          </div>
        </div>
        <div className="status-stack">
          <div className="status-pill">阶段 4 美化完成</div>
          <div className="status-meter">
            <div className="status-fill">
              <span>100%</span>
            </div>
          </div>
          <p className="muted tiny">Tailwind 风格 · 动效 · 自适应</p>
        </div>
      </motion.header>

      <motion.main className="layout" variants={staggered} initial="hidden" animate="show">
        <motion.aside className="panel card" variants={fadeIn}>
          <div className="panel-header">
            <h2>模型库</h2>
            <span className="pill">可切换</span>
          </div>
          <p className="muted">选择不同几何体，观察主视角与三视图的同步更新。</p>
          <div className="model-grid">
            {MODEL_PRESETS.map((item) => (
              <motion.button
                key={item.key}
                className={`model-card ${selectedModel === item.key ? 'active' : ''}`}
                onClick={() => setSelectedModel(item.key)}
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 320, damping: 22 }}
              >
                <div className="model-icon">{item.name.slice(0, 2)}</div>
                <div className="model-text">
                  <span>{item.name}</span>
                  <span className="muted">{item.description}</span>
                </div>
                {selectedModel === item.key && <span className="pill mini">当前</span>}
              </motion.button>
            ))}
          </div>
        </motion.aside>

        <motion.section className="workspace" variants={fadeIn}>
          <div className="viewer-card card">
            <div className="viewer-head">
              <div>
                <div className="label">3D 主视角</div>
                <p className="muted">点击模型高亮对应位置，三视图同步显示投影。</p>
              </div>
              <div className="inline-controls">
                <button className="ghost" onClick={resetView}>
                  <RefreshCw size={14} />
                  重置视角
                </button>
                <label className="toggle">
                  <input type="checkbox" checked={autoRotate} onChange={(e) => setAutoRotate(e.target.checked)} />
                  <Orbit size={14} />
                  <span>自动旋转</span>
                </label>
              </div>
            </div>
            <div className="viewport" ref={mainViewportRef}>
              <canvas ref={mainCanvasRef} />
              <div className="axis axis-x">X</div>
              <div className="axis axis-y">Y</div>
              <div className="axis axis-z">Z</div>
              <div className="gridlines" />
              <div className="highlight-marker" ref={mainMarkerRef}>
                <span className="marker-dot" />
              </div>
            </div>
          </div>

          <div className="subgrid">
            {ORTHO_VIEWS.map((view) => (
              <div className="viewer-card card" key={view.key}>
                <div className="label">{view.label}</div>
                <p className="muted">{view.hint}</p>
                <div className="viewport small" ref={orthoContainerRefs[view.key]}>
                  <canvas ref={orthoCanvasRefs[view.key]} />
                  <div className="gridlines" />
                  <div className="highlight-marker" ref={orthoMarkerRefs[view.key]}>
                    <span className="marker-dot" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </motion.section>

        <motion.aside className="panel card" variants={fadeIn}>
          <div className="panel-header">
            <h2>控制面板</h2>
            <span className="pill soft">交互</span>
          </div>
          <div className="control-grid">
            <label className="toggle">
              <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} />
              <Grid2x2 size={14} />
              <span>辅助网格</span>
            </label>
            <label className="toggle">
              <input type="checkbox" checked={showAxes} onChange={(e) => setShowAxes(e.target.checked)} />
              <Layers size={14} />
              <span>坐标轴</span>
            </label>
            <label className="toggle">
              <input type="checkbox" checked={showProjection} onChange={(e) => setShowProjection(e.target.checked)} />
              <Pointer size={14} />
              <span>投影线</span>
            </label>
            <div className="slider">
              <div className="slider-head">
                <Gauge size={14} />
                <span>旋转速度</span>
                <span className="slider-value">{rotationSpeed.toFixed(3)}</span>
              </div>
              <input
                type="range"
                min="0"
                max="0.02"
                step="0.001"
                value={rotationSpeed}
                onChange={(e) => setRotationSpeed(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="selection card subtle">
            <div className="label">对应关系高亮</div>
            {selectionInfo ? (
              <>
                <p className="muted">
                  模型「{selectionInfo.model}」被选中，投影已同步至三视图。
                </p>
                <div className="chip-row">
                  <span className="chip">坐标: {selectionInfo.point.join(', ')}</span>
                  {selectionInfo.normal && <span className="chip">法线: {selectionInfo.normal.join(', ')}</span>}
                </div>
              </>
            ) : (
              <p className="muted">点击主视角中的模型即可联动投影与高亮标记。</p>
            )}
          </div>

          <div className="progress">
            <div className="panel-header">
              <h2>阶段进度</h2>
              <span className="pill soft">Phase 4</span>
            </div>
            <div className="control-grid">
              {progressItems.map((item) => (
                <div className="control-chip" key={item.label}>
                  <span className="dot" />
                  <div className="control-text">
                    <span>{item.label}</span>
                    <span className="muted">{item.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </motion.aside>
      </motion.main>

      <motion.section className="notes card" variants={fadeIn} initial="hidden" animate="show">
        <h3>当前阶段</h3>
        <p className="muted">
          Phase 4 已完成：界面 Tailwind 风格化、关键动效、触控友好的响应式布局。可继续扩展更多教学模型或加入投影连线动画。
        </p>
      </motion.section>
    </div>
  );
}

export default App;
